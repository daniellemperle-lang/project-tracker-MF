/* App.Store holds the project data and keeps it in sync.
   GitHub mode: changes are batched for a moment, then committed to project.json.
   If a teammate saved first, we fetch their version, replay our changes on top and try again.
   Local mode: changes are kept in this browser only (handy for trying the tracker out). */
(function () {
  const App = window.App;
  const { U, M } = App;
  const LOCAL_KEY = 'tracker.local.v1';
  const SAVE_DELAY = 1200;
  const POLL_MS = 30000;

  const S = (App.Store = {
    data: null,
    sha: null,
    mode: null, // 'github' | 'local'
    gh: null,
    me: null,
    repo: null,
    canWrite: true,
    pending: [],
    saving: false,
    status: 'idle', // idle | unsaved | saving | saved | error
    error: null,
    savedAt: null,
    subs: [],

    on(fn) {
      this.subs.push(fn);
    },
    emit(type) {
      this.subs.forEach((fn) => fn(type));
    },
    setStatus(status, error) {
      this.status = status;
      this.error = error || null;
      this.emit('status');
    },

    async connect({ owner, repo, token }) {
      const gh = new App.GitHub({ owner, repo, token });
      const me = await gh.user();
      const info = await gh.repoInfo();
      gh.branch = info.default_branch || 'main';
      let file;
      try {
        file = await gh.readJSON();
      } catch (e) {
        if (e.status === 404) e.message = `There's no project.json in ${owner}/${repo}. Push the myfico-data folder first.`;
        throw e;
      }
      this.gh = gh;
      this.me = me;
      this.repo = info;
      this.mode = 'github';
      this.canWrite = !!(info.permissions && info.permissions.push);
      this.data = M.normalize(file.data);
      this.sha = file.sha;
      this.pending = [];
      this.savedAt = Date.now();
      this.setStatus('saved');
      this.startPolling();
    },

    openLocal(data) {
      this.mode = 'local';
      this.gh = null;
      this.me = null;
      this.canWrite = true;
      this.data = M.normalize(data);
      this.pending = [];
      localStorage.setItem(LOCAL_KEY, JSON.stringify(this.data));
      this.savedAt = Date.now();
      this.setStatus('saved');
    },
    localSaved() {
      try {
        const raw = localStorage.getItem(LOCAL_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (_) {
        return null;
      }
    },
    clearLocal() {
      localStorage.removeItem(LOCAL_KEY);
    },

    myName() {
      if (this.me) return this.me.name || this.me.login;
      return 'Me';
    },

    /* Every change goes through mutate(label, fn). fn must find things by id so it can be replayed. */
    mutate(label, fn) {
      if (!this.canWrite) {
        App.UI.toast('You can view this project but not edit it. Ask the owner for write access.');
        return false;
      }
      fn(this.data);
      this.pending.push({ label, fn });
      this.setStatus('unsaved');
      this.emit('change');
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.flush(), SAVE_DELAY);
      return true;
    },

    add(coll, item, label) {
      return this.mutate(label, (d) => {
        d[coll] = d[coll] || [];
        if (!d[coll].some((x) => x.id === item.id)) d[coll].push(U.clone(item));
      });
    },
    patch(coll, id, changes, label) {
      const c = U.clone(changes);
      return this.mutate(label, (d) => {
        const x = (d[coll] || []).find((y) => y.id === id);
        if (x) Object.assign(x, c);
      });
    },
    remove(coll, id, label, extra) {
      return this.mutate(label, (d) => {
        d[coll] = (d[coll] || []).filter((x) => x.id !== id);
        if (extra) extra(d);
      });
    },

    message(batch) {
      const labels = [...new Set(batch.map((b) => b.label))];
      const head = labels.length === 1 ? labels[0] : `${labels[0]} (+${labels.length - 1} more)`;
      const body = labels.length > 1 ? '\n\n' + labels.map((l) => `- ${l}`).join('\n') : '';
      return `${head.slice(0, 72)}${body}\n\nSaved from the project tracker by ${this.myName()}`;
    },

    async flush() {
      clearTimeout(this.timer);
      if (this.saving || !this.pending.length) return;
      this.saving = true;
      this.setStatus('saving');
      const batch = this.pending.splice(0);
      try {
        if (this.mode === 'local') {
          localStorage.setItem(LOCAL_KEY, JSON.stringify(this.data));
        } else {
          let text = JSON.stringify(this.data, null, 2) + '\n';
          for (let attempt = 0; ; attempt++) {
            try {
              this.sha = await this.gh.writeJSON(text, this.sha, this.message(batch));
              break;
            } catch (e) {
              if ((e.status === 409 || e.status === 422) && attempt < 4) {
                // Someone else saved first. Replay our changes on their version.
                const remote = await this.gh.readJSON();
                const base = M.normalize(remote.data);
                batch.forEach((op) => op.fn(base));
                text = JSON.stringify(base, null, 2) + '\n';
                const view = U.clone(base);
                this.pending.forEach((op) => op.fn(view)); // changes made while we were saving
                this.data = view;
                this.sha = remote.sha;
                this.emit('remote');
                continue;
              }
              throw e;
            }
          }
        }
        this.savedAt = Date.now();
        this.saving = false;
        this.setStatus(this.pending.length ? 'unsaved' : 'saved');
        if (this.pending.length) this.timer = setTimeout(() => this.flush(), SAVE_DELAY);
      } catch (e) {
        this.pending = batch.concat(this.pending);
        this.saving = false;
        const msg =
          e.status === 401
            ? 'Your GitHub token was rejected. Reconnect with a new one.'
            : e.status === 403 || e.status === 404
            ? "Your token can't write to this repository."
            : e.message;
        this.setStatus('error', msg);
      }
    },

    startPolling() {
      clearInterval(this.poll);
      this.poll = setInterval(() => this.checkRemote(), POLL_MS);
      if (!this.focusBound) {
        window.addEventListener('focus', () => this.checkRemote());
        this.focusBound = true;
      }
    },

    async checkRemote() {
      if (this.mode !== 'github' || this.saving || this.pending.length || document.hidden) return;
      try {
        const sha = await this.gh.headSha();
        if (!sha || sha === this.sha) return;
        const f = await this.gh.readJSON();
        if (this.saving || this.pending.length) return;
        this.data = M.normalize(f.data);
        this.sha = f.sha;
        this.emit('remote');
        App.UI.toast('Updated with the latest changes from your team.');
      } catch (_) {
        /* stay quiet; the next poll will try again */
      }
    },

    disconnect() {
      clearInterval(this.poll);
      Object.assign(this, { data: null, sha: null, mode: null, gh: null, me: null, repo: null, pending: [] });
    },
  });

  window.addEventListener('beforeunload', (e) => {
    if (S.pending.length || S.saving) {
      S.flush();
      e.preventDefault();
      e.returnValue = '';
    }
  });
})();
