/* Edit dialogs for every kind of thing in the project. */
(function () {
  const App = window.App;
  const { U, M, UI } = App;
  const S = App.Store;
  const esc = U.esc;
  const E = (App.Edit = {});

  const trackOptions = (d, blank = 'No track') => [
    { value: '', label: blank },
    ...M.sortedTracks(d).map((t) => ({ value: t.id, label: M.trackLabel(t) })),
  ];
  const peopleOptions = (d) => d.people.map((p) => ({ value: p.id, label: `${M.personName(p)}${p.role ? `, ${p.role}` : ''}` }));
  const weekdayOptions = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ value: i, label: U.WEEKDAYS[i] }));
  const checkDates = (a, b, form) => {
    if (a && b && b < a) {
      UI.toast('The end date is before the start date.', { error: true });
      return false;
    }
    return true;
  };

  /* ---------- tracks ---------- */
  E.track = (id) => {
    const d = S.data;
    const t = id ? M.track(d, id) : { id: U.uid('t'), name: '', phase: '', scope: '', start: U.today(), end: U.add(U.today(), 13), summary: '', activities: '', milestone: '', people: [] };
    if (!t) return;
    UI.open({
      title: id ? 'Edit track' : 'Add a track',
      wide: true,
      body: UI.fields([
        { name: 'name', label: 'Name', value: t.name, required: true },
        { name: 'phase', label: 'Phase number', type: 'number', value: t.phase, half: true },
        { name: 'scope', label: 'Scope', value: t.scope, half: true, placeholder: 'Primary, secondary…' },
        { name: 'start', label: 'Starts', type: 'date', value: t.start, half: true, required: true },
        { name: 'end', label: 'Ends', type: 'date', value: t.end, half: true, required: true },
        { name: 'summary', label: 'Summary', value: t.summary },
        { name: 'activities', label: 'Activities', type: 'textarea', rows: 4, value: t.activities, hint: 'One per line.' },
        { name: 'milestone', label: 'Phase milestone', value: t.milestone },
        { name: 'people', label: 'People on this track', type: 'checks', options: peopleOptions(d), value: t.people || [] },
      ]),
      submit: id ? 'Save track' : 'Add track',
      onSubmit: (v, form) => {
        if (!checkDates(v.start, v.end, form)) return false;
        const item = { ...v, phase: v.phase ? Number(v.phase) : '' };
        if (id) S.patch('tracks', id, item, `Update track “${v.name}”`);
        else S.add('tracks', { ...t, ...item }, `Add track “${v.name}”`);
      },
      onDelete: id
        ? () =>
            S.remove('tracks', id, `Remove track “${t.name}”`, (dd) => {
              dd.tasks.forEach((k) => k.trackId === id && (k.trackId = ''));
              dd.milestones.forEach((k) => k.trackId === id && (k.trackId = ''));
            })
        : null,
    });
  };

  /* ---------- milestones ---------- */
  E.milestone = (id, date) => {
    const d = S.data;
    const m = id ? d.milestones.find((x) => x.id === id) : { id: U.uid('m'), name: '', date: date || U.today(), trackId: '', note: '' };
    if (!m) return;
    UI.open({
      title: id ? 'Edit milestone' : 'Add a milestone',
      body: UI.fields([
        { name: 'name', label: 'Milestone', value: m.name, required: true },
        { name: 'date', label: 'Date', type: 'date', value: m.date, half: true, required: true },
        { name: 'trackId', label: 'Track', type: 'select', options: trackOptions(d), value: m.trackId, half: true },
        { name: 'note', label: 'Notes', type: 'textarea', rows: 3, value: m.note },
      ]),
      submit: id ? 'Save milestone' : 'Add milestone',
      onSubmit: (v) => {
        if (id) S.patch('milestones', id, v, `Update milestone “${v.name}”`);
        else S.add('milestones', { ...m, ...v }, `Add milestone “${v.name}”`);
      },
      onDelete: id ? () => S.remove('milestones', id, `Remove milestone “${m.name}”`) : null,
    });
  };

  /* ---------- weekly meetings ---------- */
  E.meeting = (id, weekday) => {
    const d = S.data;
    const m = id
      ? d.meetings.find((x) => x.id === id)
      : { id: U.uid('r'), name: '', weekday: weekday ?? 1, start: '10:00', end: '10:30', from: U.today(), until: d.project.end, note: '' };
    if (!m) return;
    UI.open({
      title: id ? 'Edit weekly meeting' : 'Add a weekly meeting',
      body:
        (m.placeholder ? `<p class="callout">This day and time came from the kickoff deck as a placeholder. Saving confirms it.</p>` : '') +
        UI.fields([
          { name: 'name', label: 'Meeting', value: m.name, required: true },
          { name: 'weekday', label: 'Every', type: 'select', options: weekdayOptions, value: m.weekday, half: true },
          { name: 'start', label: 'Starts', type: 'time', value: m.start, half: true, hint: 'Leave empty for async.' },
          { name: 'end', label: 'Ends', type: 'time', value: m.end, half: true },
          { name: 'from', label: 'First week', type: 'date', value: m.from, half: true },
          { name: 'until', label: 'Last week', type: 'date', value: m.until, half: true },
          { name: 'note', label: 'Notes', type: 'textarea', rows: 3, value: m.note },
        ]) +
        `<p class="hint">Weekly meetings skip the holiday closure automatically.</p>`,
      submit: id ? 'Save meeting' : 'Add meeting',
      onSubmit: (v) => {
        const item = { ...v, weekday: Number(v.weekday), placeholder: false };
        if (id) S.patch('meetings', id, item, `Update weekly meeting “${v.name}”`);
        else S.add('meetings', { ...m, ...item }, `Add weekly meeting “${v.name}”`);
      },
      onDelete: id ? () => S.remove('meetings', id, `Remove weekly meeting “${m.name}”`) : null,
    });
  };

  /* ---------- one-off events ---------- */
  E.event = (id, date) => {
    const d = S.data;
    const ev = id ? d.events.find((x) => x.id === id) : { id: U.uid('e'), name: '', date: date || U.today(), start: '', end: '', lead: '', trackId: '', note: '' };
    if (!ev) return;
    UI.open({
      title: id ? 'Edit event' : 'Add an event',
      body: UI.fields([
        { name: 'name', label: 'Event', value: ev.name, required: true },
        { name: 'date', label: 'Date', type: 'date', value: ev.date, half: true, required: true },
        { name: 'trackId', label: 'Track', type: 'select', options: trackOptions(d), value: ev.trackId, half: true },
        { name: 'start', label: 'Starts', type: 'time', value: ev.start, half: true },
        { name: 'end', label: 'Ends', type: 'time', value: ev.end, half: true },
        { name: 'lead', label: 'Lead', value: ev.lead, placeholder: 'Instrument, FICO, Joint…' },
        { name: 'note', label: 'Notes', type: 'textarea', rows: 3, value: ev.note },
      ]),
      submit: id ? 'Save event' : 'Add event',
      onSubmit: (v) => {
        if (id) S.patch('events', id, v, `Update event “${v.name}”`);
        else S.add('events', { ...ev, ...v }, `Add event “${v.name}” on ${U.fmt(v.date)}`);
      },
      onDelete: id ? () => S.remove('events', id, `Remove event “${ev.name}”`) : null,
    });
  };

  // When someone clicks an empty day: pick what to add.
  E.addOnDate = (date) => {
    const dlg = UI.open({
      title: `Add to ${U.fmtLong(date)}`,
      body: `<div class="choice">
        <button type="button" class="choice-btn" data-pick="event"><strong>Event</strong><span>A one-off meeting or session on this day</span></button>
        <button type="button" class="choice-btn" data-pick="meeting"><strong>Weekly meeting</strong><span>Repeats every ${U.WEEKDAYS[U.dow(date)]}</span></button>
        <button type="button" class="choice-btn" data-pick="milestone"><strong>Milestone</strong><span>A date the team is working toward</span></button>
        <button type="button" class="choice-btn" data-pick="task"><strong>Card due this day</strong><span>Shows on the board</span></button>
      </div>`,
      closeLabel: 'Cancel',
      noAutofocus: true,
    });
    dlg.querySelectorAll('[data-pick]').forEach(
      (b) =>
        (b.onclick = () => {
          const k = b.dataset.pick;
          if (k === 'event') E.event(null, date);
          if (k === 'meeting') E.meeting(null, U.dow(date));
          if (k === 'milestone') E.milestone(null, date);
          if (k === 'task') E.task(null, { due: date });
        })
    );
  };

  /* ---------- board cards ---------- */
  E.task = (id, preset = {}) => {
    const d = S.data;
    const t = id
      ? d.tasks.find((x) => x.id === id)
      : { id: U.uid('k'), title: '', trackId: '', scope: '', status: 'todo', assignees: [], due: '', notes: '', ...preset };
    if (!t) return;
    UI.open({
      title: id ? 'Edit card' : 'Add a card',
      wide: true,
      body: UI.fields([
        { name: 'title', label: 'Title', value: t.title, required: true },
        { name: 'status', label: 'Status', type: 'select', options: M.STATUSES.map((s) => ({ value: s.id, label: s.name })), value: t.status, half: true },
        { name: 'due', label: 'Due', type: 'date', value: t.due, half: true },
        { name: 'trackId', label: 'Track', type: 'select', options: trackOptions(d), value: t.trackId, half: true },
        { name: 'scope', label: 'Scope', value: t.scope, half: true, placeholder: 'Primary or secondary' },
        { name: 'assignees', label: 'Who’s on it', type: 'checks', options: peopleOptions(d), value: t.assignees, empty: 'Add people on the Team page first.' },
        { name: 'notes', label: 'Notes', type: 'textarea', rows: 4, value: t.notes },
      ]),
      submit: id ? 'Save card' : 'Add card',
      onSubmit: (v) => {
        if (id) S.patch('tasks', id, v, `Update card “${v.title}”`);
        else S.add('tasks', { ...t, ...v }, `Add card “${v.title}”`);
      },
      onDelete: id ? () => S.remove('tasks', id, `Remove card “${t.title}”`) : null,
    });
  };

  /* ---------- people ---------- */
  E.person = (id) => {
    const d = S.data;
    const p = id ? M.person(d, id) : { id: U.uid('p'), name: '', role: '', group: 'Design', tracks: [], email: '', open: false };
    if (!p) return;
    UI.open({
      title: id ? (p.open && !p.name ? `Fill the ${p.role.toLowerCase() || 'open'} seat` : `Edit ${p.name}`) : 'Add a person',
      wide: true,
      body: UI.fields([
        { name: 'name', label: 'Name', value: p.name, half: true, placeholder: p.open ? 'Not placed yet' : '' },
        { name: 'role', label: 'Role', value: p.role, half: true, required: true },
        { name: 'group', label: 'Team', type: 'select', options: M.GROUPS.map((g) => ({ value: g, label: g === 'Client' ? 'Client (FICO)' : g })), value: p.group, half: true },
        { name: 'email', label: 'Email', type: 'email', value: p.email, half: true },
        { name: 'tracks', label: 'Tracks', type: 'checks', options: M.sortedTracks(d).map((t) => ({ value: t.id, label: M.trackLabel(t) })), value: p.tracks },
      ]),
      submit: id ? 'Save' : 'Add person',
      onSubmit: (v) => {
        const item = { ...v, open: !v.name };
        const who = v.name || `${v.role} seat`;
        if (id) S.patch('people', id, item, `Update ${who}`);
        else S.add('people', { ...p, ...item }, `Add ${who} to the team`);
      },
      onDelete: id
        ? () =>
            S.remove('people', id, `Remove ${M.personName(p)} from the team`, (dd) => {
              dd.tasks.forEach((k) => (k.assignees = k.assignees.filter((a) => a !== id)));
              dd.tracks.forEach((k) => (k.people = (k.people || []).filter((a) => a !== id)));
            })
        : null,
    });
  };

  /* ---------- links and files ---------- */
  E.link = (id) => {
    const d = S.data;
    const r = id ? d.resources.find((x) => x.id === id) : { id: U.uid('res'), type: 'link', title: '', url: '', trackId: '', addedBy: S.myName(), added: U.today() };
    if (!r) return;
    const isFile = r.type === 'file';
    UI.open({
      title: id ? (isFile ? 'Edit file' : 'Edit link') : 'Add a link',
      body: UI.fields([
        { name: 'title', label: 'Title', value: r.title, required: true },
        ...(isFile ? [] : [{ name: 'url', label: 'Link', type: 'url', value: r.url, required: true, placeholder: 'https://' }]),
        { name: 'trackId', label: 'Track', type: 'select', options: trackOptions(d), value: r.trackId },
      ]),
      submit: id ? 'Save' : 'Add link',
      onSubmit: (v) => {
        if (!isFile && !U.safeUrl(v.url)) {
          UI.toast('Links need to start with https://', { error: true });
          return false;
        }
        if (id) S.patch('resources', id, v, `Update “${v.title}”`);
        else S.add('resources', { ...r, ...v }, `Add link “${v.title}”`);
      },
      onDelete: id
        ? () => {
            S.remove('resources', id, `Remove “${r.title}”`);
            if (isFile && S.gh) S.gh.deleteFile(r.path, `Delete file ${r.name}`).catch(() => {});
          }
        : null,
    });
  };

  E.note = (id, preset = {}) => {
    const d = S.data;
    const n = id
      ? d.notes.find((x) => x.id === id)
      : { id: U.uid('n'), title: '', body: '', trackId: '', author: S.myName(), created: U.today(), updated: U.today(), ...preset };
    if (!n) return;
    UI.open({
      title: id ? 'Edit note' : 'Write a note',
      wide: true,
      body:
        UI.fields([
          { name: 'title', label: 'Title', value: n.title, required: true },
          { name: 'trackId', label: 'Track', type: 'select', options: trackOptions(d), value: n.trackId },
          { name: 'body', label: 'Note', type: 'textarea', rows: 12, value: n.body },
        ]) + (id ? `<p class="hint">Written by ${esc(n.author)} on ${U.fmtYear(n.created)}${n.updated !== n.created ? `, edited ${U.fmtYear(n.updated)}` : ''}.</p>` : ''),
      submit: id ? 'Save note' : 'Add note',
      onSubmit: (v) => {
        if (id) S.patch('notes', id, { ...v, updated: U.today() }, `Update note “${v.title}”`);
        else S.add('notes', { ...n, ...v }, `Add note “${v.title}”`);
      },
      onDelete: id ? () => S.remove('notes', id, `Remove note “${n.title}”`) : null,
    });
  };

  /* ---------- project settings ---------- */
  E.project = () => {
    const d = S.data;
    const p = d.project;
    const c = d.closures[0] || { id: 'c-holiday', name: 'Holiday closure', start: '', end: '', note: '' };
    UI.open({
      title: 'Project settings',
      wide: true,
      body: UI.fields([
        { name: 'name', label: 'Project name', value: p.name, required: true },
        { name: 'client', label: 'Client', value: p.client, half: true },
        { name: 'agency', label: 'Studio', value: p.agency, half: true },
        { name: 'start', label: 'Starts', type: 'date', value: p.start, half: true, required: true },
        { name: 'end', label: 'Ends', type: 'date', value: p.end, half: true, required: true },
        { name: 'summary', label: 'Summary', type: 'textarea', rows: 3, value: p.summary },
        { name: 'cname', label: 'Closure', value: c.name },
        { name: 'cstart', label: 'Closed from', type: 'date', value: c.start, half: true },
        { name: 'cend', label: 'Closed until', type: 'date', value: c.end, half: true },
      ]),
      submit: 'Save settings',
      onSubmit: (v) => {
        if (!checkDates(v.start, v.end)) return false;
        S.mutate('Update project settings', (dd) => {
          Object.assign(dd.project, { name: v.name, client: v.client, agency: v.agency, start: v.start, end: v.end, summary: v.summary });
          if (v.cstart && v.cend) {
            const ex = dd.closures.find((x) => x.id === c.id);
            const next = { id: c.id, name: v.cname || 'Closure', start: v.cstart, end: v.cend, note: c.note || '' };
            if (ex) Object.assign(ex, next);
            else dd.closures.push(next);
          } else dd.closures = dd.closures.filter((x) => x.id !== c.id);
        });
      },
    });
  };

  /* Open whatever a calendar or list item points at. */
  E.item = (kind, id) => {
    if (kind === 'meeting') E.meeting(id);
    else if (kind === 'event') E.event(id);
    else if (kind === 'milestone') E.milestone(id);
    else if (kind === 'task') E.task(id);
  };
})();
