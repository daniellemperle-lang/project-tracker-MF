/* Shared helpers (App.U) and project model logic (App.M).
   Dates are plain 'YYYY-MM-DD' strings in local time, so they compare as text. */
(function () {
  const App = (window.App = window.App || {});
  const U = (App.U = {});

  U.esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  U.uid = (p) => `${p || 'x'}-${Math.random().toString(36).slice(2, 7)}${Date.now().toString(36).slice(-4)}`;
  U.safeUrl = (u) => {
    const s = String(u || '').trim();
    return /^https?:\/\//i.test(s) ? s : null;
  };
  U.clone = (o) => JSON.parse(JSON.stringify(o));
  U.qs = (k) => new URLSearchParams(location.search).get(k);
  U.clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  /* ---------- dates ---------- */
  U.parse = (iso) => {
    const [y, m, d] = String(iso).split('-').map(Number);
    return new Date(y, m - 1, d);
  };
  U.iso = (dt) =>
    `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  U.add = (iso, n) => {
    const d = U.parse(iso);
    d.setDate(d.getDate() + n);
    return U.iso(d);
  };
  U.diff = (a, b) => Math.round((U.parse(b) - U.parse(a)) / 864e5); // days from a to b
  U.dow = (iso) => U.parse(iso).getDay(); // 0 = Sunday
  U.monday = (iso) => U.add(iso, -((U.dow(iso) + 6) % 7));
  U.isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  U.today = () => {
    const q = U.qs('today'); // ?today=2027-01-20 lets you preview another day
    return U.isDate(q) ? q : U.iso(new Date());
  };
  U.fmt = (iso, o) => U.parse(iso).toLocaleDateString('en-US', o || { month: 'short', day: 'numeric' });
  U.fmtLong = (iso) => U.fmt(iso, { weekday: 'long', month: 'long', day: 'numeric' });
  U.fmtYear = (iso) => U.fmt(iso, { month: 'short', day: 'numeric', year: 'numeric' });
  U.fmtRange = (a, b) => {
    if (!b || a === b) return U.fmt(a);
    const A = U.parse(a), B = U.parse(b);
    if (A.getMonth() === B.getMonth() && A.getFullYear() === B.getFullYear()) return `${U.fmt(a)}–${B.getDate()}`;
    return `${U.fmt(a)} – ${U.fmt(b)}`;
  };
  U.time = (t) => {
    if (!t) return '';
    let [h, m] = t.split(':').map(Number);
    const ap = h >= 12 ? 'pm' : 'am';
    h = h % 12 || 12;
    return m ? `${h}:${String(m).padStart(2, '0')}${ap}` : `${h}${ap}`;
  };
  U.timeRange = (a, b) => (a ? (b ? `${U.time(a)}–${U.time(b)}` : U.time(a)) : '');
  U.WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

  U.relTime = (ts) => {
    const s = (Date.now() - new Date(ts).getTime()) / 1000;
    if (s < 45) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    if (s < 86400) return `${Math.round(s / 3600)} h ago`;
    if (s < 86400 * 7) return `${Math.round(s / 86400)} d ago`;
    return new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  U.size = (n) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
  U.initials = (name) =>
    String(name || '')
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => w[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || '?';

  /* ---------- base64 that survives accents and emoji ---------- */
  U.bytesToB64 = (bytes) => {
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  };
  U.b64encode = (str) => U.bytesToB64(new TextEncoder().encode(str));
  U.b64decode = (b64) => {
    const bin = atob(String(b64).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  };

  /* ---------- project model ---------- */
  const M = (App.M = {});
  M.STATUSES = [
    { id: 'todo', name: 'To do' },
    { id: 'doing', name: 'In progress' },
    { id: 'review', name: 'In review' },
    { id: 'done', name: 'Done' },
  ];
  M.GROUPS = ['Strategy', 'Design', 'Production', 'Client', 'Other'];

  M.normalize = (d) => {
    d = d && typeof d === 'object' ? d : {};
    d.version = d.version || 1;
    d.project = Object.assign(
      { name: 'Untitled project', client: '', start: U.iso(new Date()), end: U.add(U.iso(new Date()), 90), summary: '' },
      d.project || {}
    );
    ['closures', 'tracks', 'milestones', 'meetings', 'events', 'tasks', 'people', 'resources', 'notes'].forEach((k) => {
      if (!Array.isArray(d[k])) d[k] = [];
    });
    d.tasks.forEach((t) => (t.assignees = Array.isArray(t.assignees) ? t.assignees : []));
    d.people.forEach((p) => (p.tracks = Array.isArray(p.tracks) ? p.tracks : []));
    return d;
  };

  M.track = (d, id) => d.tracks.find((t) => t.id === id) || null;
  M.person = (d, id) => d.people.find((p) => p.id === id) || null;
  M.personName = (p) => (p ? (p.open && !p.name ? 'Open seat' : p.name) : '');
  M.trackLabel = (t) => (t ? (t.phase ? `Phase ${t.phase}, ${t.name}` : t.name) : 'No track');
  M.sortedTracks = (d) =>
    d.tracks.slice().sort((a, b) => (a.phase || 99) - (b.phase || 99) || a.start.localeCompare(b.start));

  M.closure = (d, iso) => d.closures.find((c) => iso >= c.start && iso <= c.end) || null;
  M.closed = (d, iso) => !!M.closure(d, iso);

  // Working weeks: a week only counts if at least one weekday is open.
  M.weeks = (d) => {
    const out = [];
    let n = 0;
    for (let m = U.monday(d.project.start); m <= d.project.end; m = U.add(m, 7)) {
      let closed = true;
      for (let i = 0; i < 5; i++) if (!M.closed(d, U.add(m, i))) { closed = false; break; }
      out.push({ monday: m, num: closed ? null : ++n, closed });
    }
    return out;
  };
  M.weekOf = (d, iso) => M.weeks(d).find((w) => w.monday === U.monday(iso)) || null;
  M.activeTracks = (d, iso) => M.sortedTracks(d).filter((t) => iso >= t.start && iso <= t.end);

  // Everything that happens between two dates: weekly meetings, one-off events, milestones, tasks due.
  M.items = (d, from, to, opt = {}) => {
    const out = [];
    if (opt.meetings !== false)
      for (const m of d.meetings) {
        const s = m.from || d.project.start;
        const e = m.until || d.project.end;
        for (let x = from; x <= to; x = U.add(x, 1)) {
          if (U.dow(x) !== Number(m.weekday) || x < s || x > e || M.closed(d, x)) continue;
          out.push({ kind: 'meeting', date: x, start: m.start, end: m.end, title: m.name, ref: m });
        }
      }
    if (opt.events !== false)
      for (const ev of d.events)
        if (ev.date >= from && ev.date <= to)
          out.push({ kind: 'event', date: ev.date, start: ev.start, end: ev.end, title: ev.name, ref: ev });
    if (opt.milestones !== false)
      for (const ms of d.milestones)
        if (ms.date >= from && ms.date <= to) out.push({ kind: 'milestone', date: ms.date, title: ms.name, ref: ms });
    if (opt.tasks !== false)
      for (const t of d.tasks)
        if (t.due && t.status !== 'done' && t.due >= from && t.due <= to)
          out.push({ kind: 'task', date: t.due, title: t.title, ref: t });
    const rank = { milestone: 0, event: 1, meeting: 1, task: 2 };
    out.sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        rank[a.kind] - rank[b.kind] ||
        (a.start || '99').localeCompare(b.start || '99')
    );
    return out;
  };

  M.itemWhen = (it) => {
    if (it.kind === 'milestone') return 'Milestone';
    if (it.kind === 'task') return 'Due';
    return it.start ? U.timeRange(it.start, it.end) : 'Async';
  };

  M.resourceKind = (r) => {
    if (r.type === 'file') return 'File';
    const u = (r.url || '').toLowerCase();
    if (u.includes('figma.com')) return 'Figma';
    if (u.includes('sharepoint.com')) return 'SharePoint';
    if (u.includes('teams.microsoft') || u.includes('teams.live')) return 'Teams';
    if (u.includes('docs.google') || u.includes('drive.google')) return 'Google';
    if (u.includes('github.com')) return 'GitHub';
    return 'Link';
  };
})();
