/* Page views. Each returns HTML for <main>; bind functions add drag behaviour after render. */
(function () {
  const App = window.App;
  const { U, M, UI } = App;
  const S = App.Store;
  const esc = U.esc;
  const V = (App.V = {});
  const st = (App.state = App.state || {
    calMonth: null,
    calHide: {},
    boardTrack: '',
    boardPerson: '',
    resTrack: '',
  });

  const trackName = (d, id) => {
    const t = M.track(d, id);
    return t ? t.name : '';
  };
  const avatars = (d, ids, max = 4) => {
    const ps = (ids || []).map((id) => M.person(d, id)).filter(Boolean);
    if (!ps.length) return '';
    const extra = ps.length > max ? `<span class="av more">+${ps.length - max}</span>` : '';
    return `<span class="avs">${ps.slice(0, max).map((p) => UI.avatar(p)).join('')}${extra}</span>`;
  };
  const pageHead = (title, sub, actions = '') => `
    <div class="page-head">
      <div><h1>${esc(title)}</h1>${sub ? `<p class="lede">${sub}</p>` : ''}</div>
      <div class="actions">${actions}</div>
    </div>`;

  // Working-week index of a date inside a track, e.g. "week 2 of 3".
  const trackWeek = (d, t, iso) => {
    const ws = M.weeks(d).filter((w) => w.num && w.monday >= U.monday(t.start) && w.monday <= t.end);
    const i = ws.findIndex((w) => w.monday === U.monday(iso));
    return { at: i + 1, of: ws.length };
  };

  /* =========================================================
     Overview
     ========================================================= */
  V.overview = () => {
    const d = S.data;
    const p = d.project;
    const today = U.today();
    const weeks = M.weeks(d);
    const total = weeks.filter((w) => w.num).length;
    const wk = M.weekOf(d, today);
    const span = Math.max(1, U.diff(p.start, p.end));
    const pct = U.clamp(U.diff(p.start, today) / span, 0, 1);
    const before = today < p.start;
    const after = today > p.end;
    const mon = U.monday(today);
    const sun = U.add(mon, 6);
    const daysLeft = Math.max(0, U.diff(today, p.end));

    // Summary: week
    let weekValue, weekSub;
    if (before) {
      weekValue = `Starts in ${U.diff(today, p.start)} days`;
      weekSub = U.fmtLong(p.start);
    } else if (after) {
      weekValue = 'Wrapped';
      weekSub = `Ended ${U.fmtYear(p.end)}`;
    } else if (wk && wk.closed) {
      const c = M.closure(d, today);
      weekValue = 'Studio closed';
      weekSub = c ? `${esc(c.name)}, back ${U.fmt(U.add(c.end, 1))}` : '';
    } else {
      weekValue = `${wk ? wk.num : '—'} <span class="muted">of ${total}</span>`;
      weekSub = `${U.fmtRange(mon, U.add(mon, 4))}, ${daysLeft} days to ${U.fmt(p.end)}`;
    }

    // Summary: current phase
    const active = M.activeTracks(d, today);
    const nextTrack = M.sortedTracks(d).find((t) => t.start > today);
    let phaseValue, phaseSub;
    if (active.length) {
      phaseValue = active.map((t) => esc(t.name)).join(' and ');
      const w = trackWeek(d, active[0], today);
      phaseSub = `${w.at > 0 ? `Week ${w.at} of ${w.of}, ` : ''}${active.length > 1 && active.every((t) => t.end === active[0].end) ? 'both end' : 'ends'} ${U.fmt(active[0].end)}`;
    } else if (nextTrack) {
      phaseValue = `<span class="muted">Next:</span> ${esc(nextTrack.name)}`;
      phaseSub = `Starts ${U.fmt(nextTrack.start)}`;
    } else {
      phaseValue = '<span class="muted">None running</span>';
      phaseSub = '';
    }

    // Summary: next milestone
    const ms = d.milestones.filter((m) => (m.end || m.date) >= today).sort((a, b) => a.date.localeCompare(b.date));
    const next = ms[0];
    const inDays = (iso) => {
      const n = U.diff(today, iso);
      return n <= 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;
    };

    // Summary: cards
    const count = (s) => d.tasks.filter((t) => t.status === s).length;
    const dueWeek = d.tasks.filter((t) => t.due && t.status !== 'done' && t.due >= mon && t.due <= sun).length;

    // This week
    const items = M.items(d, mon, sun);
    const row = (x, dateLabel) => `<li><button class="ag-item k-${x.kind}" data-action="open-item" data-kind="${x.kind}" data-id="${x.ref.id}">
        ${dateLabel ? `<span class="ag-d">${dateLabel}</span>` : ''}<span class="ag-when">${esc(M.itemWhen(x))}</span><span class="ag-title">${esc(x.title)}</span></button></li>`;
    const days = [];
    for (let i = 0; i < 7; i++) {
      const day = U.add(mon, i);
      const its = items.filter((x) => x.date === day);
      const cl = M.closure(d, day);
      if (i > 4 && !its.length) continue;
      days.push(`<li class="ag-day ${day < today ? 'past' : ''} ${day === today ? 'today' : ''}">
        <div class="ag-date"><span>${U.fmt(day, { weekday: 'short' })} ${U.parse(day).getDate()}</span>${day === today ? '<span class="ag-today">Today</span>' : ''}</div>
        <ul class="ag-items">${its.length ? its.map((x) => row(x)).join('') : `<li class="ag-empty">${cl ? esc(cl.name) : 'Nothing scheduled'}</li>`}</ul>
      </li>`);
    }
    const later = M.items(d, U.add(sun, 1), U.add(sun, 21), { tasks: false }).slice(0, 5);

    // Tracks
    const tracks = M.sortedTracks(d);
    const X = (iso) => (U.clamp(U.diff(p.start, iso), 0, span) / span) * 100;
    const trackRows = tracks
      .map(
        (t) => `<li><button class="mt-name" data-action="edit-track" data-id="${t.id}">${esc(t.name)}</button><span class="mt-lane"><span class="mt-bar ${today >= t.start && today <= t.end ? 'on' : ''}" style="left:${X(t.start)}%;width:${Math.max(1, X(t.end) - X(t.start))}%"></span></span><span class="mt-dates">${U.fmtRange(t.start, t.end)}</span></li>`
      )
      .join('');
    const todayX = before || after ? null : X(today);

    // Side lists
    const placed = d.people.filter((x) => !x.open || x.name);
    const open = d.people.filter((x) => x.open && !x.name);
    const recent = [
      ...d.resources.map((r) => ({ kind: 'res', date: r.added || '', title: r.title, sub: M.resourceKind(r), id: r.id })),
      ...d.notes.map((n) => ({ kind: 'note', date: n.updated || n.created || '', title: n.title, sub: 'Note', id: n.id })),
    ]
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 5);

    return `
      ${pageHead('Overview', esc(p.summary ? p.summary.split('. ')[0] + '.' : ''))}

      <section class="summary panel" aria-label="Project at a glance">
        <a class="sum-cell" id="sum-week" href="#timeline">
          <span class="label">Week</span>
          <span class="value">${weekValue}</span>
          <span class="meter" aria-hidden="true"><span style="width:${pct * 100}%"></span></span>
          <span class="sub">${weekSub}</span>
        </a>
        <a class="sum-cell" id="sum-phase" href="#timeline">
          <span class="label">Current phase</span>
          <span class="value">${phaseValue}</span>
          <span class="sub">${phaseSub}</span>
        </a>
        ${
          next
            ? `<button class="sum-cell" id="sum-ms" data-action="edit-milestone" data-id="${next.id}">
                <span class="label">Next milestone</span>
                <span class="value">${esc(next.name)}</span>
                <span class="sub">${U.fmt(next.date, { weekday: 'short', month: 'short', day: 'numeric' })}, ${inDays(next.date)}</span>
              </button>`
            : `<div class="sum-cell"><span class="label">Next milestone</span><span class="value muted">None ahead</span></div>`
        }
        <a class="sum-cell" id="sum-cards" href="#board">
          <span class="label">Cards</span>
          <span class="value">${count('done')} <span class="muted">of ${d.tasks.length} done</span></span>
          <span class="sub">${count('doing')} in progress, ${count('review')} in review, ${dueWeek} due this week</span>
        </a>
      </section>

      <div class="ov-grid">
        <div class="ov-main">
          <section class="panel" id="this-week" aria-label="This week">
            <header class="panel-head"><h2>This week</h2><span class="muted">${U.fmtRange(mon, sun)}</span><a class="ph-link" href="#calendar">Calendar</a></header>
            <ol class="agenda">${days.join('')}</ol>
            ${
              later.length
                ? `<div class="later"><h3>Coming up</h3><ul class="ag-items">${later
                    .map((x) => row(x, U.fmt(x.date, { weekday: 'short', month: 'short', day: 'numeric' })))
                    .join('')}</ul></div>`
                : ''
            }
          </section>

          <section class="panel">
            <header class="panel-head"><h2>Tracks</h2><span class="muted">${U.fmtYear(p.start)} – ${U.fmtYear(p.end)}</span><a class="ph-link" href="#timeline">Timeline</a></header>
            <div class="mini-gantt">
              <ul>${trackRows}</ul>
              ${todayX != null ? `<span class="mt-today" style="--x:${(todayX / 100).toFixed(4)}" aria-hidden="true"></span>` : ''}
            </div>
          </section>
        </div>

        <div class="ov-side">
          <section class="panel">
            <header class="panel-head"><h2>Milestones</h2><button class="ph-link" data-action="add-milestone">Add</button></header>
            <ul class="kv">${
              ms.length
                ? ms
                    .slice(0, 6)
                    .map(
                      (m) => `<li><button data-action="edit-milestone" data-id="${m.id}"><span class="kv-k">${U.fmt(m.date)}</span><span class="kv-v">${esc(m.name)}</span><span class="kv-x">${inDays(m.date)}</span></button></li>`
                    )
                    .join('')
                : '<li class="muted">No milestones ahead.</li>'
            }</ul>
          </section>

          <section class="panel">
            <header class="panel-head"><h2>Team</h2><span class="muted">${placed.length} people${open.length ? `, ${open.length} open seat${open.length > 1 ? 's' : ''}` : ''}</span><a class="ph-link" href="#team">Team</a></header>
            <ul class="kv two">${d.people
              .map(
                (x) => `<li><button data-action="edit-person" data-id="${x.id}"><span class="kv-v">${UI.avatar(x)}<span class="${x.open && !x.name ? 'muted' : ''}">${esc(M.personName(x))}</span></span><span class="kv-x">${esc(x.role)}</span></button></li>`
              )
              .join('')}</ul>
          </section>

          <section class="panel">
            <header class="panel-head"><h2>Files and notes</h2><a class="ph-link" href="#files">All</a></header>
            <ul class="kv">${
              recent.length
                ? recent
                    .map(
                      (r) => `<li><button data-action="${r.kind === 'note' ? 'edit-note' : 'open-resource'}" data-id="${r.id}"><span class="kv-k">${esc(r.sub)}</span><span class="kv-v">${esc(r.title)}</span><span class="kv-x">${r.date ? U.fmt(r.date) : ''}</span></button></li>`
                    )
                    .join('')
                : '<li class="muted">Add links, files and notes on the Files page.</li>'
            }</ul>
          </section>
        </div>
      </div>`;
  };

  /* =========================================================
     Timeline (tracks Gantt)
     ========================================================= */
  const COL = 64; // px per week
  const PX = COL / 7;
  const LBL = 220;

  V.timeline = () => {
    const d = S.data;
    const p = d.project;
    const weeks = M.weeks(d);
    const start = weeks[0].monday;
    const W = weeks.length * COL;
    const x = (iso) => U.diff(start, iso) * PX;
    const today = U.today();
    const tracks = M.sortedTracks(d);

    // Month labels
    const months = [];
    let m = U.iso(new Date(U.parse(start).getFullYear(), U.parse(start).getMonth(), 1));
    const endEdge = U.add(weeks[weeks.length - 1].monday, 6);
    while (m <= endEdge) {
      const pos = Math.max(0, x(m));
      months.push(`<span class="g-month" style="left:${pos}px">${U.fmt(m, { month: 'short' })}${U.parse(m).getMonth() === 0 || !months.length ? ` ${U.parse(m).getFullYear()}` : ''}</span>`);
      const dt = U.parse(m);
      m = U.iso(new Date(dt.getFullYear(), dt.getMonth() + 1, 1));
    }
    const monthLines = months.length;

    const weekCells = weeks
      .map(
        (w) => `<span class="g-week ${w.closed ? 'closed' : ''} ${w.monday === U.monday(today) ? 'now' : ''}" style="left:${x(w.monday)}px;width:${COL}px">
          <span class="g-wd">${U.parse(w.monday).getDate()}</span><span class="g-wn">${w.num ? `W${w.num}` : 'Closed'}</span></span>`
      )
      .join('');

    const rows = tracks
      .map((t) => {
        const left = x(t.start);
        const width = Math.max(PX, (U.diff(t.start, t.end) + 1) * PX);
        const people = avatars(d, t.people, 3);
        const live = today >= t.start && today <= t.end;
        return `<div class="g-row">
          <div class="g-label">
            <button class="g-name" data-action="edit-track" data-id="${t.id}">
              <span class="g-phase">${t.phase ? `Phase ${t.phase}` : 'Track'}${t.scope ? `, ${esc(t.scope.toLowerCase())}` : ''}</span>
              <span>${esc(t.name)}</span>
            </button>
          </div>
          <div class="g-lane" style="width:${W}px">
            <div class="bar ${live ? 'live' : ''}" data-drag="track" data-id="${t.id}" style="left:${left}px;width:${width}px" tabindex="0" role="button" aria-label="${esc(t.name)}, ${U.fmtRange(t.start, t.end)}. Drag to move, drag the edges to change dates.">
              <span class="h l" data-handle="l"></span>
              <span class="bar-name">${esc(t.name)}</span>
              <span class="bar-dates">${U.fmtRange(t.start, t.end)}</span>
              ${people}
              <span class="h r" data-handle="r"></span>
            </div>
          </div>
        </div>`;
      })
      .join('');

    // Milestones in lanes so labels don't collide
    const lanes = [];
    const msSorted = d.milestones.slice().sort((a, b) => a.date.localeCompare(b.date));
    const msHtml = msSorted
      .map((mm) => {
        const mx = x(mm.date) + PX / 2;
        const w = 20 + mm.name.length * 6.3 + 44;
        let lane = lanes.findIndex((end) => end < mx - 6);
        if (lane === -1) {
          lane = lanes.length;
          lanes.push(0);
        }
        lanes[lane] = mx + w;
        return `<button class="ms ${mm.date < today ? 'past' : ''}" data-drag="milestone" data-id="${mm.id}" style="left:${mx}px;top:${lane * 26 + 10}px" title="${esc(mm.note || '')}">
          <span class="ms-dot"></span><span class="ms-label">${esc(mm.name)}</span><span class="ms-d">${U.fmt(mm.date)}</span></button>`;
      })
      .join('');
    const msHeight = Math.max(1, lanes.length) * 26 + 34;

    const closures = d.closures
      .map(
        (c) => `<span class="g-closed" style="left:${LBL + x(c.start)}px;width:${(U.diff(c.start, c.end) + 1) * PX}px" title="${esc(c.name)}"><span>${esc(c.name)}</span></span>`
      )
      .join('');
    const todayLine =
      today >= start && today <= endEdge ? `<span class="g-today" style="left:${LBL + x(today) + PX / 2}px"><span>Today</span></span>` : '';
    const monthRules = months.map((h) => h.replace('g-month', 'g-mrule').replace(/>.*<\/span>/, '></span>')).join('');

    const totalWeeks = weeks.filter((w) => w.num).length;
    return `
      ${pageHead(
        'Timeline',
        `${totalWeeks} working weeks, ${U.fmtYear(p.start)} to ${U.fmtYear(p.end)}. Drag a bar to move it, or drag its edges to change dates.`,
        `<button class="btn ghost" data-action="edit-project">Project settings</button>
         <button class="btn ghost" data-action="add-milestone">Add milestone</button>
         <button class="btn primary" data-action="add-track">Add track</button>`
      )}
      <div class="gantt" id="gantt">
        <div class="g-inner" style="width:${LBL + W}px;--lbl:${LBL}px">
          <div class="g-overlays" style="left:${LBL}px">${monthRules}</div>
          ${closures}
          <div class="g-head">
            <div class="g-label g-corner"><span>Track</span></div>
            <div class="g-scale" style="width:${W}px">
              <div class="g-months">${months.join('')}</div>
              <div class="g-weeks">${weekCells}</div>
            </div>
          </div>
          ${rows}
          <div class="g-row g-msrow">
            <div class="g-label"><span class="g-name static"><span class="g-phase">Key dates</span><span>Milestones</span></span></div>
            <div class="g-lane ms-lane" style="width:${W}px;height:${msHeight}px">${msHtml}</div>
          </div>
          ${todayLine}
        </div>
      </div>

      <section class="panel phases">
        <header class="panel-head"><h2>Phases</h2><span class="muted">Click a track to edit its dates, activities and people</span></header>
        <div class="tbl-wrap"><table class="tbl">
          <thead><tr><th>Phase</th><th>Track</th><th>Dates</th><th>Focus</th><th>Milestone</th><th>Cards done</th><th>People</th></tr></thead>
          <tbody>
          ${tracks
            .map((t) => {
              const cards = d.tasks.filter((k) => k.trackId === t.id);
              const done = cards.filter((k) => k.status === 'done').length;
              return `<tr class="${today >= t.start && today <= t.end ? 'live' : ''}">
                <td class="muted">${t.phase ? t.phase : ''}</td>
                <td><button class="cell-btn" data-action="edit-track" data-id="${t.id}">${esc(t.name)}</button>${t.scope ? `<span class="cell-sub">${esc(t.scope)}</span>` : ''}</td>
                <td class="nowrap">${U.fmtRange(t.start, t.end)}</td>
                <td>${esc(t.summary || '')}</td>
                <td>${esc(t.milestone || '')}</td>
                <td class="nowrap">${cards.length ? `${done} of ${cards.length}` : ''}</td>
                <td>${avatars(d, t.people, 5)}</td>
              </tr>`;
            })
            .join('')}
          </tbody>
        </table></div>
      </section>`;
  };

  V.bindTimeline = (main) => {
    const g = main.querySelector('#gantt');
    if (!g) return;
    // Scroll so today is in view
    const t = g.querySelector('.g-today');
    if (t && !App.state.ganttScrolled) {
      g.scrollLeft = Math.max(0, parseFloat(t.style.left) - LBL - 160);
      App.state.ganttScrolled = true;
    }
    g.querySelectorAll('[data-drag]').forEach((el) => {
      el.addEventListener('pointerdown', (e) => {
        if (e.button !== 0) return;
        const kind = el.dataset.drag;
        const id = el.dataset.id;
        const handle = e.target.dataset.handle || 'move';
        const startX = e.clientX;
        const left0 = parseFloat(el.style.left);
        const width0 = parseFloat(el.style.width) || 0;
        let days = 0;
        let moved = false;
        el.setPointerCapture(e.pointerId);
        el.classList.add('dragging');
        const onMove = (ev) => {
          days = Math.round((ev.clientX - startX) / PX);
          if (Math.abs(ev.clientX - startX) > 3) moved = true;
          if (kind === 'track') {
            if (handle === 'move') el.style.left = `${left0 + days * PX}px`;
            if (handle === 'l') {
              const dd = Math.min(days, width0 / PX - 1);
              el.style.left = `${left0 + dd * PX}px`;
              el.style.width = `${width0 - dd * PX}px`;
            }
            if (handle === 'r') el.style.width = `${Math.max(PX, width0 + days * PX)}px`;
          } else el.style.left = `${left0 + days * PX}px`;
        };
        const onUp = () => {
          el.removeEventListener('pointermove', onMove);
          el.removeEventListener('pointerup', onUp);
          el.removeEventListener('pointercancel', onUp);
          el.classList.remove('dragging');
          if (!moved) {
            if (kind === 'track') App.Edit.track(id);
            else App.Edit.milestone(id);
            return;
          }
          if (!days) {
            App.render();
            return;
          }
          if (kind === 'track') {
            const tr = M.track(S.data, id);
            let s = tr.start, en = tr.end;
            if (handle === 'move') { s = U.add(s, days); en = U.add(en, days); }
            if (handle === 'l') s = U.add(s, Math.min(days, U.diff(tr.start, tr.end)));
            if (handle === 'r') en = U.add(en, Math.max(days, -U.diff(tr.start, tr.end)));
            S.patch('tracks', id, { start: s, end: en }, `Move “${tr.name}” to ${U.fmtRange(s, en)}`);
          } else {
            const mm = S.data.milestones.find((z) => z.id === id);
            const nd = U.add(mm.date, days);
            S.patch('milestones', id, { date: nd, ...(mm.end ? { end: U.add(mm.end, days) } : {}) }, `Move milestone “${mm.name}” to ${U.fmt(nd)}`);
          }
        };
        el.addEventListener('pointermove', onMove);
        el.addEventListener('pointerup', onUp);
        el.addEventListener('pointercancel', onUp);
      });
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          if (el.dataset.drag === 'track') App.Edit.track(el.dataset.id);
          else App.Edit.milestone(el.dataset.id);
        }
      });
    });
  };

  /* =========================================================
     Calendar (month)
     ========================================================= */
  V.calendar = () => {
    const d = S.data;
    const today = U.today();
    if (!st.calMonth) {
      const base = today < d.project.start ? d.project.start : today > d.project.end ? d.project.end : today;
      st.calMonth = base.slice(0, 8) + '01';
    }
    const first = st.calMonth;
    const fd = U.parse(first);
    const last = U.iso(new Date(fd.getFullYear(), fd.getMonth() + 1, 0));
    const gridStart = U.monday(first);
    const gridEnd = U.add(U.monday(last), 6);
    const hide = st.calHide;
    const tracks = M.sortedTracks(d).filter((t) => !hide['t:' + t.id]);
    const items = M.items(d, gridStart, gridEnd, {
      meetings: !hide.meetings,
      events: !hide.events,
      milestones: !hide.milestones,
      tasks: !hide.tasks,
    }).filter((it) => !(it.ref.trackId && hide['t:' + it.ref.trackId]));

    const rows = [];
    for (let ws = gridStart; ws <= gridEnd; ws = U.add(ws, 7)) {
      const we = U.add(ws, 6);
      const segs = tracks
        .filter((t) => t.start <= we && t.end >= ws)
        .map((t) => ({ t, a: Math.max(0, U.diff(ws, t.start)), b: Math.min(6, U.diff(ws, t.end)) }));
      const wk = M.weekOf(d, ws);
      const nTrack = segs.length;
      let cells = '';
      for (let i = 0; i < 7; i++) {
        const day = U.add(ws, i);
        const out = day < first || day > last;
        const cl = M.closure(d, day);
        cells += `<div class="c-bg ${out ? 'out' : ''} ${cl ? 'closed' : ''} ${i > 4 ? 'wkend' : ''}" style="grid-column:${i + 1};grid-row:1 / -1" data-action="add-on-date" data-date="${day}" aria-hidden="true"></div>`;
        cells += `<div class="c-num ${day === today ? 'today' : ''} ${out ? 'out' : ''}" style="grid-column:${i + 1};grid-row:1">
          <span>${U.parse(day).getDate()}</span>${i === 0 && wk ? `<span class="c-wk">${wk.num ? `W${wk.num}` : 'Closed'}</span>` : ''}${cl && day === cl.start ? `<span class="c-cl">${esc(cl.name)}</span>` : ''}</div>`;
        const its = items.filter((x) => x.date === day);
        const shown = its.slice(0, 5);
        cells += `<div class="c-items" style="grid-column:${i + 1};grid-row:${nTrack + 2}">
          ${shown
            .map(
              (x) => `<button class="c-item k-${x.kind}" data-action="open-item" data-kind="${x.kind}" data-id="${x.ref.id}" title="${esc(x.title)}">
                <span class="c-when">${esc(x.kind === 'meeting' || x.kind === 'event' ? (x.start ? U.time(x.start) : 'Async') : x.kind === 'task' ? 'Due' : '')}</span><span class="c-t">${esc(x.title)}</span></button>`
            )
            .join('')}
          ${its.length > shown.length ? `<button class="c-more" data-action="day-list" data-date="${day}">${its.length - shown.length} more</button>` : ''}
        </div>`;
      }
      const bars = segs
        .map(
          (s, k) => `<button class="c-track ${s.t.start < ws ? 'cont-l' : ''} ${s.t.end > we ? 'cont-r' : ''}" style="grid-column:${s.a + 1} / ${s.b + 2};grid-row:${k + 2}" data-action="edit-track" data-id="${s.t.id}">
            <span>${esc(s.t.name)}</span></button>`
        )
        .join('');
      rows.push(`<div class="c-week" style="grid-template-rows:auto ${nTrack ? `repeat(${nTrack}, 22px)` : ''} 1fr">${cells}${bars}</div>`);
    }

    const prev = U.iso(new Date(fd.getFullYear(), fd.getMonth() - 1, 1));
    const next = U.iso(new Date(fd.getFullYear(), fd.getMonth() + 1, 1));
    const chip = (key, label, cls = '') =>
      `<button class="chip ${hide[key] ? '' : 'on'} ${cls}" data-action="cal-toggle" data-key="${key}" aria-pressed="${!hide[key]}">${esc(label)}</button>`;

    return `
      ${pageHead(
        'Calendar',
        'Tracks run across the top of each week. Click any empty day to add something.',
        `<button class="btn ghost" data-action="add-meeting">Add weekly meeting</button>
         <button class="btn primary" data-action="add-event">Add event</button>`
      )}
      <div class="cal-bar">
        <div class="cal-nav">
          <button class="icon-btn" data-action="cal-go" data-month="${prev}" aria-label="Previous month"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M10 3L5 8l5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
          <h2>${U.fmt(first, { month: 'long', year: 'numeric' })}</h2>
          <button class="icon-btn" data-action="cal-go" data-month="${next}" aria-label="Next month"><svg viewBox="0 0 16 16" width="16" height="16"><path d="M6 3l5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
          <button class="btn ghost small" data-action="cal-go" data-month="${today.slice(0, 8)}01">Today</button>
        </div>
        <div class="chips" role="group" aria-label="Show on calendar">
          ${M.sortedTracks(d).map((t) => chip('t:' + t.id, t.name)).join('')}
          <span class="chip-sep"></span>
          ${chip('meetings', 'Weekly meetings')}${chip('events', 'Events')}${chip('milestones', 'Milestones')}${chip('tasks', 'Cards due')}
        </div>
      </div>
      <div class="cal">
        <div class="c-dows">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((x) => `<span>${x}</span>`).join('')}</div>
        ${rows.join('')}
      </div>
      <p class="legend"><span class="legend-item k-meeting">Weekly meeting</span><span class="legend-item k-event">Event</span><span class="legend-item k-milestone">Milestone</span><span class="legend-item k-task">Card due</span></p>`;
  };

  V.dayList = (date) => {
    const d = S.data;
    const its = M.items(d, date, date);
    UI.open({
      title: U.fmtLong(date),
      body: `<ul class="ag-items day-list">${its
        .map(
          (x) => `<li><button class="ag-item k-${x.kind}" data-kind="${x.kind}" data-id="${x.ref.id}"><span class="ag-when">${esc(M.itemWhen(x))}</span><span class="ag-title">${esc(x.title)}</span></button></li>`
        )
        .join('')}</ul>`,
      onOpen: (dlg) =>
        dlg.querySelectorAll('.day-list button').forEach((b) => (b.onclick = () => App.Edit.item(b.dataset.kind, b.dataset.id))),
      noAutofocus: true,
    });
  };

  /* =========================================================
     Board
     ========================================================= */
  V.board = () => {
    const d = S.data;
    const today = U.today();
    const tasks = d.tasks.filter(
      (t) => (!st.boardTrack || t.trackId === st.boardTrack) && (!st.boardPerson || (st.boardPerson === 'none' ? !t.assignees.length : t.assignees.includes(st.boardPerson)))
    );
    const col = (s) => {
      const list = tasks.filter((t) => t.status === s.id).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
      return `<section class="col" data-status="${s.id}" aria-label="${s.name}">
        <header class="col-head"><h2>${s.name}</h2><span class="col-n">${list.length}</span></header>
        <div class="col-body" data-drop="${s.id}">
          ${list
            .map((t) => {
              const late = t.due && t.due < today && t.status !== 'done';
              return `<article class="card ${t.status === 'done' ? 'done' : ''}" draggable="true" data-id="${t.id}" tabindex="0">
                <span class="card-track">${esc(trackName(d, t.trackId) || 'No track')}${t.scope && t.scope !== 'Primary' ? `, ${esc(t.scope.toLowerCase())}` : ''}</span>
                <h3>${esc(t.title)}</h3>
                <div class="card-foot"><span class="card-due ${late ? 'late' : ''}">${t.due ? (late ? 'Overdue, ' : '') + U.fmt(t.due) : ''}</span>${avatars(d, t.assignees, 3)}</div>
              </article>`;
            })
            .join('')}
          <button class="col-add" data-action="add-task" data-status="${s.id}">Add a card</button>
        </div>
      </section>`;
    };
    return `
      ${pageHead(
        'Board',
        'Deliverables from the kickoff deck, one card each. Drag cards between columns.',
        `<label class="sel"><span>Track</span><select data-filter="boardTrack"><option value="">All tracks</option>${M.sortedTracks(d)
          .map((t) => `<option value="${t.id}" ${st.boardTrack === t.id ? 'selected' : ''}>${esc(t.name)}</option>`)
          .join('')}</select></label>
         <label class="sel"><span>Person</span><select data-filter="boardPerson"><option value="">Everyone</option><option value="none" ${st.boardPerson === 'none' ? 'selected' : ''}>Not assigned</option>${d.people
          .map((p) => `<option value="${p.id}" ${st.boardPerson === p.id ? 'selected' : ''}>${esc(M.personName(p))}${p.open && !p.name ? `, ${esc(p.role)}` : ''}</option>`)
          .join('')}</select></label>
         <button class="btn primary" data-action="add-task">Add card</button>`
      )}
      <div class="board">${M.STATUSES.map(col).join('')}</div>`;
  };

  V.bindBoard = (main) => {
    let dragId = null;
    main.querySelectorAll('.card').forEach((c) => {
      c.addEventListener('dragstart', (e) => {
        dragId = c.dataset.id;
        c.classList.add('dragging');
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragId);
      });
      c.addEventListener('dragend', () => c.classList.remove('dragging'));
      c.addEventListener('click', () => App.Edit.task(c.dataset.id));
      c.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          App.Edit.task(c.dataset.id);
        }
      });
    });
    main.querySelectorAll('[data-drop]').forEach((z) => {
      z.addEventListener('dragover', (e) => {
        e.preventDefault();
        z.classList.add('over');
      });
      z.addEventListener('dragleave', (e) => {
        if (!z.contains(e.relatedTarget)) z.classList.remove('over');
      });
      z.addEventListener('drop', (e) => {
        e.preventDefault();
        z.classList.remove('over');
        const id = dragId || e.dataTransfer.getData('text/plain');
        const t = S.data.tasks.find((x) => x.id === id);
        const to = z.dataset.drop;
        if (t && t.status !== to) {
          const name = M.STATUSES.find((s) => s.id === to).name;
          S.patch('tasks', id, { status: to }, `Move “${t.title}” to ${name}`);
        }
      });
    });
  };

  /* =========================================================
     Team
     ========================================================= */
  V.team = () => {
    const d = S.data;
    const groups = M.GROUPS.map((g) => ({ g, people: d.people.filter((p) => (p.group || 'Other') === g) })).filter((x) => x.people.length);
    const collab =
      S.mode === 'github'
        ? `<section class="panel access" id="access"><header class="panel-head"><h2>Who can open this tracker</h2><button class="ph-link" data-action="share">Share</button></header><div class="access-list" id="access-list"><span class="muted">Loading collaborators from GitHub…</span></div></section>`
        : '';
    return `
      ${pageHead('Team', 'Place people on tracks and cards. Fill an open seat by giving it a name.', `<button class="btn primary" data-action="add-person">Add person</button>`)}
      <section class="panel">
        <div class="tbl-wrap"><table class="tbl team-tbl">
          <thead><tr><th>Name</th><th>Role</th><th>Tracks</th><th>Open cards</th><th>Email</th></tr></thead>
          ${groups
            .map(
              ({ g, people }) => `<tbody>
              <tr class="grp"><th colspan="5">${g === 'Client' ? 'Client (FICO)' : g} <span class="muted">${people.length}</span></th></tr>
              ${people
                .map((p) => {
                  const openCards = d.tasks.filter((t) => t.assignees.includes(p.id) && t.status !== 'done').length;
                  const tr = (p.tracks || []).map((id) => M.track(d, id)).filter(Boolean);
                  const seat = p.open && !p.name;
                  return `<tr class="${seat ? 'seat' : ''}">
                    <td><button class="cell-btn name-cell" data-action="edit-person" data-id="${p.id}">${UI.avatar(p)}<span>${esc(seat ? 'Open seat' : p.name)}</span></button></td>
                    <td>${esc(p.role)}</td>
                    <td>${tr.length ? tr.map((t) => `<span class="tag">${esc(t.name)}</span>`).join('') : `<span class="muted">${seat ? 'Click the name to place someone' : '—'}</span>`}</td>
                    <td>${openCards || '<span class="muted">0</span>'}</td>
                    <td>${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ''}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>`
            )
            .join('')}
        </table></div>
      </section>
      ${collab}`;
  };

  V.bindTeam = async (main) => {
    const box = main.querySelector('#access-list');
    if (!box || !S.gh) return;
    try {
      const list = await S.gh.collaborators();
      box.innerHTML = list
        .map(
          (c) => `<a class="gh-user" href="${esc(c.html_url)}" target="_blank" rel="noopener"><img src="${esc(c.avatar_url)}&s=64" alt="" width="28" height="28"><span>${esc(c.login)}</span><span class="muted">${esc(c.role_name || '')}</span></a>`
        )
        .join('');
    } catch (e) {
      box.innerHTML = `<span class="muted">Only people with write access can see the collaborator list.</span>`;
    }
  };

  /* =========================================================
     Files and notes
     ========================================================= */
  V.files = () => {
    const d = S.data;
    const f = st.resTrack;
    const res = d.resources.filter((r) => !f || r.trackId === f).sort((a, b) => (b.added || '').localeCompare(a.added || ''));
    const notes = d.notes.filter((n) => !f || n.trackId === f).sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
    const uploadOk = S.mode === 'github';
    return `
      ${pageHead(
        'Files and notes',
        uploadOk
          ? 'Links point to Figma, SharePoint or anywhere else. Uploaded files are stored in your private GitHub repo.'
          : 'Links point to Figma, SharePoint or anywhere else. Connect to GitHub to upload files.',
        `<label class="sel"><span>Track</span><select data-filter="resTrack"><option value="">All tracks</option>${M.sortedTracks(d)
          .map((t) => `<option value="${t.id}" ${f === t.id ? 'selected' : ''}>${esc(t.name)}</option>`)
          .join('')}</select></label>
         <button class="btn ghost" data-action="add-link">Add link</button>
         <button class="btn ghost" data-action="upload" ${uploadOk ? '' : 'disabled title="Connect to GitHub to upload files"'}>Upload file</button>
         <button class="btn primary" data-action="add-note">Write note</button>`
      )}
      <div class="files-grid">
        <section class="panel res-list" aria-label="Files and links">
          <header class="panel-head"><h2>Files and links</h2><span class="muted">${res.length}</span></header>
          ${
            res.length
              ? `<ul>${res
                  .map(
                    (r) => `<li class="res">
                    <button class="res-open" data-action="open-resource" data-id="${r.id}">
                      <span class="res-kind">${esc(M.resourceKind(r))}</span>
                      <span class="res-title">${esc(r.title)}</span>
                      <span class="res-meta">${esc(trackName(d, r.trackId) || '')}${r.size ? `${r.trackId ? ', ' : ''}${U.size(r.size)}` : ''}</span>
                      <span class="res-by">${esc(r.addedBy || '')}${r.added ? `, ${U.fmt(r.added)}` : ''}</span>
                    </button>
                    <button class="icon-btn" data-action="edit-resource" data-id="${r.id}" aria-label="Edit ${esc(r.title)}"><svg viewBox="0 0 16 16" width="14" height="14"><path d="M2 14l1-4 8-8 3 3-8 8-4 1z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg></button>
                  </li>`
                  )
                  .join('')}</ul>`
              : `<p class="empty">No files or links${f ? ' on this track' : ''} yet. Add the Figma files, SharePoint folders and documents the team keeps reaching for.</p>`
          }
        </section>
        <section class="panel notes" aria-label="Notes">
          <header class="panel-head"><h2>Notes</h2><span class="muted">${notes.length}</span></header>
          ${
            notes.length
              ? notes
                  .map(
                    (n) => `<button class="note" data-action="edit-note" data-id="${n.id}">
                    <span class="note-title">${esc(n.title)}</span>
                    <span class="note-body">${esc((n.body || '').replace(/\s+/g, ' ').slice(0, 220))}${(n.body || '').length > 220 ? '…' : ''}</span>
                    <span class="note-meta">${esc(trackName(d, n.trackId) || 'General')}, ${U.fmt(n.updated || n.created)}${n.author ? `, ${esc(n.author)}` : ''}</span>
                  </button>`
                  )
                  .join('')
              : `<p class="empty">No notes${f ? ' on this track' : ''} yet. Capture decisions, feedback and open questions here.</p>`
          }
        </section>
      </div>
      <input type="file" id="file-input" hidden>`;
  };

  V.openResource = async (id) => {
    const r = S.data.resources.find((x) => x.id === id);
    if (!r) return;
    if (r.type !== 'file') {
      const u = U.safeUrl(r.url);
      if (u) window.open(u, '_blank', 'noopener');
      return;
    }
    if (!S.gh) return UI.toast('Connect to GitHub to open uploaded files.');
    const win = window.open('', '_blank');
    const t = UI.toast(`Opening ${r.name}…`);
    try {
      const blob = await S.gh.fileBlob(r.path);
      const url = URL.createObjectURL(blob);
      if (win) win.location = url;
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = r.name;
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (e) {
      if (win) win.close();
      UI.toast(`Couldn't open the file: ${e.message}`, { error: true });
    }
    t.remove();
  };

  V.upload = (main) => {
    const input = main.querySelector('#file-input');
    if (!input) return;
    input.value = '';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      if (file.size > 25 * 1048576) return UI.toast('Files over 25 MB are too big for this. Add a SharePoint or Figma link instead.', { error: true });
      const id = U.uid('res');
      const safe = file.name.replace(/[^\w.\- ]+/g, '').replace(/\s+/g, '-') || 'file';
      const path = `files/${id}-${safe}`;
      const t = UI.toast(`Uploading ${file.name}…`, { ms: 60000 });
      try {
        const buf = new Uint8Array(await file.arrayBuffer());
        await S.gh.uploadFile(path, U.bytesToB64(buf), `Upload ${file.name}`);
        S.add(
          'resources',
          { id, type: 'file', title: file.name.replace(/\.[^.]+$/, ''), name: file.name, path, size: file.size, trackId: st.resTrack || '', addedBy: S.myName(), added: U.today() },
          `Add file “${file.name}”`
        );
        UI.toast(`Uploaded ${file.name}.`);
      } catch (e) {
        UI.toast(`Upload failed: ${e.message}`, { error: true });
      }
      t.remove();
    };
    input.click();
  };

  /* =========================================================
     History (git commits)
     ========================================================= */
  V.history = () => {
    if (S.mode !== 'github')
      return `${pageHead('History', 'History lives in git. Connect to GitHub and every save shows up here as a commit.')}`;
    return `
      ${pageHead(
        'History',
        `Every save is a git commit in <a href="${esc(S.gh.webUrl())}" target="_blank" rel="noopener">${esc(S.gh.owner)}/${esc(S.gh.repo)}</a>. Open one to see exactly what changed.`,
        `<a class="btn ghost" href="${esc(S.gh.webUrl('/commits'))}" target="_blank" rel="noopener">Open on GitHub</a>`
      )}
      <ol class="commits panel" id="commits"><li class="muted">Loading commits…</li></ol>`;
  };

  V.bindHistory = async (main) => {
    const box = main.querySelector('#commits');
    if (!box || !S.gh) return;
    try {
      const list = await S.gh.commits();
      box.innerHTML = list
        .map((c) => {
          const [head, ...rest] = c.commit.message.split('\n');
          const bullets = rest.filter((l) => l.startsWith('- ')).map((l) => `<li>${esc(l.slice(2))}</li>`).join('');
          const who = c.author ? c.author.login : c.commit.author.name;
          return `<li class="commit">
            ${c.author ? `<img src="${esc(c.author.avatar_url)}&s=64" alt="" width="28" height="28">` : `<span class="av">${esc(U.initials(who))}</span>`}
            <div class="cm-main"><a href="${esc(c.html_url)}" target="_blank" rel="noopener" class="cm-msg">${esc(head)}</a>${bullets ? `<ul>${bullets}</ul>` : ''}
              <span class="cm-meta">${esc(who)}, ${U.relTime(c.commit.author.date)}</span></div>
            <a class="cm-sha" href="${esc(c.html_url)}" target="_blank" rel="noopener">${c.sha.slice(0, 7)}</a>
          </li>`;
        })
        .join('');
    } catch (e) {
      box.innerHTML = `<li class="muted">Couldn't load history: ${esc(e.message)}</li>`;
    }
  };
})();
