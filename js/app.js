/* App shell: connect screen, navigation, sharing and click handling. */
(function () {
  const App = window.App;
  const { U, M, UI, V } = App;
  const S = App.Store;
  const esc = U.esc;
  const st = App.state;
  const CFG = window.TRACKER_CONFIG || {};
  const TOKEN_KEY = 'tracker.token';
  const REPO_KEY = 'tracker.repo';

  const NAV = [
    { id: 'overview', label: 'Overview' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'board', label: 'Board' },
    { id: 'team', label: 'Team' },
    { id: 'files', label: 'Files and notes' },
    { id: 'history', label: 'History' },
  ];
  const route = () => {
    const r = (location.hash || '#overview').slice(1);
    return NAV.some((n) => n.id === r) ? r : 'overview';
  };
  const root = () => document.getElementById('app');

  const repoParam = () => {
    const q = U.qs('data');
    if (q && /^[\w.-]+\/[\w.-]+$/.test(q)) return q;
    return localStorage.getItem(REPO_KEY) || CFG.dataRepo || '';
  };
  const shareLink = () => {
    const base = location.href.split('#')[0].split('?')[0];
    return S.gh ? `${base}?data=${S.gh.owner}/${S.gh.repo}` : base;
  };

  /* ---------------- connect screen ---------------- */
  function renderConnect(error, typedRepo) {
    const repo = typedRepo || repoParam();
    const local = S.localSaved();
    document.title = 'Project tracker';
    root().innerHTML = `
      <div class="connect">
        <p class="c-head"><span class="c-mark" aria-hidden="true"></span>Project tracker</p>
        <section class="panel c-form">
          <h1>Connect to GitHub</h1>
          <p class="muted">The project data sits in a private GitHub repository. Connect once on this computer to open it. Every change you make becomes a commit your team can see.</p>
          <form id="connect-form" novalidate>
            ${UI.fields([
              { name: 'repo', label: 'Data repository', value: repo, required: true, placeholder: 'your-username/myfico-data', hint: 'The private repo that holds project.json.' },
              { name: 'token', label: 'GitHub token', type: 'password', value: '', required: true, autocomplete: 'off', placeholder: 'github_pat_… or ghp_…', hint: 'Stored only in this browser.' },
            ])}
            ${error ? `<p class="form-error" role="alert">${esc(error)}</p>` : ''}
            <button class="btn primary" type="submit">Connect</button>
          </form>
          <details class="howto">
            <summary>How do I get a token?</summary>
            <div>
              <h3>If you own the data repo</h3>
              <ol>
                <li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">New fine-grained token</a> on GitHub.</li>
                <li>Under Repository access, choose Only select repositories and pick your data repo.</li>
                <li>Under Permissions, set Contents to Read and write.</li>
                <li>Generate the token, copy it and paste it above.</li>
              </ol>
              <h3>If someone invited you</h3>
              <ol>
                <li>Accept the invitation email from GitHub first.</li>
                <li>Open <a href="https://github.com/settings/tokens/new?scopes=repo&description=Project%20tracker" target="_blank" rel="noopener">New classic token</a>. The repo scope is already ticked. Pick an expiry.</li>
                <li>Generate the token, copy it and paste it above.</li>
              </ol>
              <p class="hint">Fine-grained tokens don't work yet for repos you were invited to, so collaborators use a classic token.</p>
            </div>
          </details>
        </section>
        <section class="panel c-local">
          <h2>Just trying it out?</h2>
          <p>Open a project.json file from your computer. Changes stay in this browser until you connect to GitHub.</p>
          <div class="row">
            <button class="btn ghost" data-action="open-local-file">Open project file</button>
            ${local ? `<button class="btn ghost" data-action="continue-local">Continue “${esc(local.project && local.project.name)}”</button>` : ''}
          </div>
          <input type="file" id="local-file" accept=".json,application/json" hidden>
        </section>
      </div>`;

    const form = root().querySelector('#connect-form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const v = UI.read(form);
      const m = v.repo.replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/$/, '');
      if (!/^[\w.-]+\/[\w.-]+$/.test(m)) return renderConnect('Write the repository as owner/name, for example daniel/myfico-data.', v.repo);
      if (!v.token) return renderConnect('Paste your GitHub token.', m);
      const btn = form.querySelector('button[type=submit]');
      btn.disabled = true;
      btn.textContent = 'Connecting…';
      await connect(m, v.token);
    });
    const fileInput = root().querySelector('#local-file');
    root().querySelector('[data-action=open-local-file]').onclick = () => fileInput.click();
    fileInput.onchange = async () => {
      const f = fileInput.files[0];
      if (!f) return;
      try {
        S.openLocal(JSON.parse(await f.text()));
        localStorage.setItem('tracker.mode', 'local');
        start();
      } catch (_) {
        UI.toast("That file isn't valid project JSON.", { error: true });
      }
    };
    const cont = root().querySelector('[data-action=continue-local]');
    if (cont)
      cont.onclick = () => {
        S.openLocal(local);
        localStorage.setItem('tracker.mode', 'local');
        start();
      };
  }

  async function connect(repo, token) {
    const [owner, name] = repo.split('/');
    try {
      await S.connect({ owner, repo: name, token });
      localStorage.setItem(TOKEN_KEY, token);
      localStorage.setItem(REPO_KEY, repo);
      localStorage.removeItem('tracker.mode');
      start();
    } catch (e) {
      const msg =
        e.status === 401
          ? 'GitHub rejected that token. Check it was copied in full and hasn’t expired.'
          : e.status === 404
          ? e.message.includes('project.json')
            ? e.message
            : `Can't find ${repo}. Check the name, and that your token has access to it.`
          : e.message;
      if (e.status === 401) localStorage.removeItem(TOKEN_KEY);
      renderConnect(msg, repo);
    }
  }

  /* ---------------- app shell ---------------- */
  function start() {
    const me = S.me;
    root().innerHTML = `
      <a class="skip" href="#main">Skip to content</a>
      <header class="top">
        <a class="brand" href="#overview"><span class="brand-name"></span><span class="brand-client"></span></a>
        <nav class="nav" aria-label="Sections">${NAV.map((n) => `<a href="#${n.id}" data-nav="${n.id}">${n.label}</a>`).join('')}</nav>
        <div class="top-right">
          <span id="sync" class="sync" aria-live="polite"></span>
          <button class="me" data-action="account" aria-label="Account">${
            me ? `<img src="${esc(me.avatar_url)}&s=64" alt="" width="30" height="30">` : '<span class="av">L</span>'
          }</button>
          <button class="btn light" data-action="share">Share</button>
        </div>
      </header>
      <main id="main" tabindex="-1"></main>`;
    root().onclick = onClick;
    root().onchange = onChange;
    render();
    renderSync();
  }

  function render() {
    if (!S.data) return;
    const r = route();
    const main = document.getElementById('main');
    if (!main) return;
    document.title = `${S.data.project.name}, ${NAV.find((n) => n.id === r).label}`;
    root().querySelector('.brand-name').textContent = S.data.project.name;
    root().querySelector('.brand-client').textContent = [S.data.project.client, S.data.project.agency].filter(Boolean).join(' x ');
    root().querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === r));
    const g = main.querySelector('#gantt');
    const keepLeft = g ? g.scrollLeft : null;
    main.className = `view-${r}`;
    main.innerHTML = V[r]();
    if (r === 'timeline') {
      V.bindTimeline(main);
      const ng = main.querySelector('#gantt');
      if (ng && keepLeft != null) ng.scrollLeft = keepLeft;
    }
    if (r === 'board') V.bindBoard(main);
    if (r === 'team') V.bindTeam(main);
    if (r === 'history') V.bindHistory(main);
  }
  App.render = render;

  function renderSync() {
    const el = document.getElementById('sync');
    if (!el) return;
    const s = S.status;
    let html;
    if (S.mode === 'local') html = s === 'unsaved' || s === 'saving' ? 'Saving…' : 'Saved in this browser';
    else if (s === 'unsaved') html = 'Unsaved changes';
    else if (s === 'saving') html = 'Saving to GitHub…';
    else if (s === 'error') html = `<span class="err">Not saved. ${esc(S.error || '')}</span> <button class="linkish" data-action="retry-save">Try again</button>`;
    else html = `Saved ${S.savedAt ? U.relTime(S.savedAt) : ''}`;
    if (S.mode === 'github' && !S.canWrite) html = 'View only';
    el.innerHTML = html;
    el.dataset.state = s;
  }
  setInterval(renderSync, 20000);

  S.on((type) => {
    if (type === 'status') renderSync();
    if (type === 'change' || type === 'remote') render();
  });
  window.addEventListener('hashchange', () => {
    render();
    const main = document.getElementById('main');
    if (main) window.scrollTo(0, 0);
  });

  /* ---------------- sharing and account ---------------- */
  function openShare() {
    if (S.mode !== 'github') {
      UI.open({
        title: 'Share this tracker',
        body: `<p>Right now this project is saved in this browser only, so there’s nothing to share yet.</p>
          <p>Push the data folder to a private GitHub repo, then connect to it. After that, Share gives you a link and invites teammates.</p>
          <p><button type="button" class="btn ghost" data-dl>Download project.json</button></p>`,
        onOpen: (dlg) => (dlg.querySelector('[data-dl]').onclick = downloadJSON),
      });
      return;
    }
    const link = shareLink();
    const gh = S.gh;
    UI.open({
      title: 'Share this tracker',
      wide: true,
      body: `
        <ol class="steps">
          <li>
            <h3>Copy the link</h3>
            <div class="copy-row"><input readonly value="${esc(link)}" aria-label="Link to this tracker"><button type="button" class="btn primary" data-copy>Copy link</button></div>
          </li>
          <li>
            <h3>Invite them on GitHub</h3>
            <p>The project data is private, so each person needs access to <strong>${esc(gh.owner)}/${esc(gh.repo)}</strong>. Add their GitHub username as a collaborator. GitHub emails them an invitation to accept.</p>
            <a class="btn ghost" href="${esc(gh.webUrl('/settings/access'))}" target="_blank" rel="noopener">Open collaborator settings</a>
          </li>
          <li>
            <h3>They connect once</h3>
            <p>After accepting, they open the link and paste a GitHub token. Collaborators on a personal repo need a <a href="https://github.com/settings/tokens/new?scopes=repo&description=Project%20tracker" target="_blank" rel="noopener">classic token with the repo scope</a>. The connect screen walks them through it.</p>
          </li>
        </ol>
        <h3 class="sub">People with access</h3>
        <div class="access-list" id="share-access"><span class="muted">Loading…</span></div>`,
      noAutofocus: true,
      onOpen: async (dlg) => {
        dlg.querySelector('[data-copy]').onclick = async (e) => {
          if (await UI.copy(link)) {
            e.target.textContent = 'Copied';
            setTimeout(() => (e.target.textContent = 'Copy link'), 1800);
          }
        };
        const box = dlg.querySelector('#share-access');
        try {
          const list = await gh.collaborators();
          box.innerHTML = list
            .map(
              (c) => `<a class="gh-user" href="${esc(c.html_url)}" target="_blank" rel="noopener"><img src="${esc(c.avatar_url)}&s=64" alt="" width="28" height="28"><span>${esc(c.login)}</span><span class="muted">${esc(c.role_name || '')}</span></a>`
            )
            .join('');
        } catch (_) {
          box.innerHTML = `<span class="muted">Open the collaborator settings on GitHub to see who has access.</span>`;
        }
      },
    });
  }

  function downloadJSON() {
    const blob = new Blob([JSON.stringify(S.data, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'project.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }

  function openAccount() {
    const gh = S.gh;
    UI.open({
      title: S.mode === 'github' ? 'Connected to GitHub' : 'Working in this browser',
      body:
        S.mode === 'github'
          ? `<p>Signed in as <strong>${esc(S.me.login)}</strong>${S.me.name ? ` (${esc(S.me.name)})` : ''}.</p>
             <p>Project data: <a href="${esc(gh.webUrl())}" target="_blank" rel="noopener">${esc(gh.owner)}/${esc(gh.repo)}</a>, branch ${esc(gh.branch)}.${S.canWrite ? '' : ' You have view access only.'}</p>
             <div class="row"><button type="button" class="btn ghost" data-dl>Download project.json</button><button type="button" class="btn ghost danger" data-out>Disconnect this browser</button></div>
             <p class="hint">Disconnecting removes your token from this browser. The project stays on GitHub.</p>`
          : `<p>Changes are kept in this browser only.</p>
             <div class="row"><button type="button" class="btn ghost" data-dl>Download project.json</button><button type="button" class="btn ghost" data-out>Connect to GitHub</button></div>`,
      onOpen: (dlg) => {
        dlg.querySelector('[data-dl]').onclick = downloadJSON;
        dlg.querySelector('[data-out]').onclick = async () => {
          if (S.pending.length) await S.flush();
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem('tracker.mode');
          S.disconnect();
          UI.close();
          renderConnect();
        };
      },
      noAutofocus: true,
    });
  }

  /* ---------------- click handling ---------------- */
  function onClick(e) {
    const el = e.target.closest('[data-action]');
    if (!el || !root().contains(el)) return;
    const a = el.dataset.action;
    const id = el.dataset.id;
    const E = App.Edit;
    const handlers = {
      'edit-track': () => E.track(id),
      'add-track': () => E.track(null),
      'edit-milestone': () => E.milestone(id),
      'add-milestone': () => E.milestone(null),
      'open-item': () => E.item(el.dataset.kind, id),
      'add-event': () => E.event(null),
      'add-meeting': () => E.meeting(null),
      'add-on-date': () => E.addOnDate(el.dataset.date),
      'day-list': () => V.dayList(el.dataset.date),
      'cal-go': () => {
        st.calMonth = el.dataset.month;
        render();
      },
      'cal-toggle': () => {
        st.calHide[el.dataset.key] = !st.calHide[el.dataset.key];
        render();
      },
      'add-task': () => E.task(null, el.dataset.status ? { status: el.dataset.status, trackId: st.boardTrack || '' } : { trackId: st.boardTrack || '' }),
      'edit-person': () => E.person(id),
      'add-person': () => E.person(null),
      'add-link': () => E.link(null),
      'edit-resource': () => E.link(id),
      'open-resource': () => V.openResource(id),
      upload: () => V.upload(document.getElementById('main')),
      'add-note': () => E.note(null, { trackId: st.resTrack || '' }),
      'edit-note': () => E.note(id),
      'edit-project': () => E.project(),
      share: openShare,
      account: openAccount,
      'retry-save': () => S.flush(),
    };
    if (handlers[a]) {
      e.preventDefault();
      handlers[a]();
    }
  }

  function onChange(e) {
    const f = e.target.dataset && e.target.dataset.filter;
    if (f) {
      st[f] = e.target.value;
      render();
    }
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    const repo = repoParam();
    const token = localStorage.getItem(TOKEN_KEY);
    if (U.qs('data')) localStorage.setItem(REPO_KEY, repoParam());
    const local = S.localSaved();
    if (repo && token) {
      root().innerHTML = `<div class="loading"><span>Opening ${esc(repo)}…</span></div>`;
      await connect(repo, token);
    } else if (local && localStorage.getItem('tracker.mode') === 'local' && !U.qs('data')) {
      S.openLocal(local);
      start();
    } else renderConnect();
  }
  document.addEventListener('DOMContentLoaded', boot);
})();
