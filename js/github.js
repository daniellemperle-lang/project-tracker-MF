/* A small client for the GitHub REST API.
   The tracker keeps its data in one file (project.json) inside a private repository,
   so every save is a real git commit you can see in the repo's history. */
(function () {
  const App = window.App;
  const U = App.U;
  const API = 'https://api.github.com';

  class GitHub {
    constructor({ owner, repo, token, branch, path }) {
      this.owner = owner;
      this.repo = repo;
      this.token = token;
      this.branch = branch || 'main';
      this.path = path || 'project.json';
    }

    get base() {
      return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`;
    }

    static encPath(p) {
      return p.split('/').map(encodeURIComponent).join('/');
    }

    async req(path, opts = {}) {
      const headers = {
        Accept: opts.accept || 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
      };
      if (this.token) headers.Authorization = `Bearer ${this.token}`;
      if (opts.body) headers['Content-Type'] = 'application/json';
      let res;
      try {
        res = await fetch(API + path, {
          method: opts.method || 'GET',
          headers,
          cache: 'no-store',
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
      } catch (e) {
        const err = new Error("Couldn't reach GitHub. Check your internet connection.");
        err.status = 0;
        throw err;
      }
      if (!res.ok) {
        let msg = '';
        try {
          msg = (await res.json()).message || '';
        } catch (_) {}
        const err = new Error(msg || `GitHub answered ${res.status}`);
        err.status = res.status;
        throw err;
      }
      if (opts.blob) return res.blob();
      if (res.status === 204) return null;
      return res.json();
    }

    user() {
      return this.req('/user');
    }
    repoInfo() {
      return this.req(this.base);
    }

    async readJSON() {
      const r = await this.req(`${this.base}/contents/${GitHub.encPath(this.path)}?ref=${encodeURIComponent(this.branch)}`);
      let text;
      if (r.content && r.encoding === 'base64') text = U.b64decode(r.content);
      else {
        // Files over 1 MB come back without content; fetch the blob instead.
        const blob = await this.req(`${this.base}/git/blobs/${r.sha}`);
        text = U.b64decode(blob.content);
      }
      return { data: JSON.parse(text), sha: r.sha };
    }

    async headSha() {
      const r = await this.req(`${this.base}/contents/${GitHub.encPath(this.path)}?ref=${encodeURIComponent(this.branch)}`);
      return r.sha;
    }

    async writeJSON(text, sha, message) {
      const r = await this.req(`${this.base}/contents/${GitHub.encPath(this.path)}`, {
        method: 'PUT',
        body: { message, content: U.b64encode(text), sha, branch: this.branch },
      });
      return r.content.sha;
    }

    commits() {
      return this.req(`${this.base}/commits?per_page=40&sha=${encodeURIComponent(this.branch)}`);
    }

    collaborators() {
      return this.req(`${this.base}/collaborators?per_page=50`);
    }

    uploadFile(path, base64, message) {
      return this.req(`${this.base}/contents/${GitHub.encPath(path)}`, {
        method: 'PUT',
        body: { message, content: base64, branch: this.branch },
      });
    }

    fileBlob(path) {
      return this.req(`${this.base}/contents/${GitHub.encPath(path)}?ref=${encodeURIComponent(this.branch)}`, {
        accept: 'application/vnd.github.raw',
        blob: true,
      });
    }

    async deleteFile(path, message) {
      const meta = await this.req(`${this.base}/contents/${GitHub.encPath(path)}?ref=${encodeURIComponent(this.branch)}`);
      return this.req(`${this.base}/contents/${GitHub.encPath(path)}`, {
        method: 'DELETE',
        body: { message, sha: meta.sha, branch: this.branch },
      });
    }

    webUrl(sub = '') {
      return `https://github.com/${this.owner}/${this.repo}${sub}`;
    }
  }

  App.GitHub = GitHub;
})();
