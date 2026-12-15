/* Dialogs, form fields and toasts. */
(function () {
  const App = window.App;
  const U = App.U;
  const UI = (App.UI = {});
  const esc = U.esc;

  UI.toast = (msg, opts = {}) => {
    const box = document.getElementById('toasts');
    const el = document.createElement('div');
    el.className = 'toast' + (opts.error ? ' error' : '');
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => el.classList.add('out'), opts.ms || 3600);
    setTimeout(() => el.remove(), (opts.ms || 3600) + 400);
    return el;
  };

  UI.field = (f) => {
    const id = `f-${f.name}`;
    const v = f.value ?? '';
    const req = f.required ? 'required' : '';
    const ph = f.placeholder ? `placeholder="${esc(f.placeholder)}"` : '';
    let input;
    switch (f.type) {
      case 'textarea':
        input = `<textarea id="${id}" name="${f.name}" rows="${f.rows || 5}" ${req} ${ph}>${esc(v)}</textarea>`;
        break;
      case 'select':
        input = `<select id="${id}" name="${f.name}">${f.options
          .map((o) => `<option value="${esc(o.value)}" ${String(o.value) === String(v) ? 'selected' : ''}>${esc(o.label)}</option>`)
          .join('')}</select>`;
        break;
      case 'checks':
        input = `<div class="checks" id="${id}">${
          f.options.length
            ? f.options
                .map(
                  (o) =>
                    `<label class="check"><input type="checkbox" name="${f.name}" value="${esc(o.value)}" ${
                      (v || []).includes(o.value) ? 'checked' : ''
                    }><span>${esc(o.label)}</span></label>`
                )
                .join('')
            : `<p class="hint">${esc(f.empty || 'Nothing to choose yet.')}</p>`
        }</div>`;
        break;
      case 'checkbox':
        return `<div class="field ${f.half ? 'half' : ''}"><label class="check solo"><input type="checkbox" name="${f.name}" value="1" ${
          v ? 'checked' : ''
        }><span>${esc(f.label)}</span></label>${f.hint ? `<p class="hint">${esc(f.hint)}</p>` : ''}</div>`;
      default:
        input = `<input id="${id}" type="${f.type || 'text'}" name="${f.name}" value="${esc(v)}" ${req} ${ph} ${
          f.autocomplete ? `autocomplete="${f.autocomplete}"` : ''
        }>`;
    }
    const label = f.type === 'checks' ? `<span class="label">${esc(f.label)}</span>` : `<label for="${id}">${esc(f.label)}</label>`;
    return `<div class="field ${f.half ? 'half' : ''}">${label}${input}${f.hint ? `<p class="hint">${esc(f.hint)}</p>` : ''}</div>`;
  };
  UI.fields = (list) => `<div class="fields">${list.map(UI.field).join('')}</div>`;

  UI.read = (form) => {
    const out = {};
    form.querySelectorAll('[name]').forEach((el) => {
      if (el.type === 'checkbox') {
        const group = form.querySelectorAll(`[name="${el.name}"]`).length > 1 || el.closest('.checks');
        if (group) {
          out[el.name] = out[el.name] || [];
          if (el.checked) out[el.name].push(el.value);
        } else out[el.name] = el.checked;
      } else if (el.type !== 'file') out[el.name] = el.value.trim();
    });
    return out;
  };

  /* open({ title, body, submit, onSubmit, onDelete, deleteLabel, wide, footer }) */
  UI.open = (o) => {
    const dlg = document.getElementById('dialog');
    dlg.className = o.wide ? 'wide' : '';
    dlg.innerHTML = `
      <form class="dlg" novalidate>
        <header class="dlg-head">
          <h2>${esc(o.title)}</h2>
          <button type="button" class="icon-btn" data-close aria-label="Close">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" stroke-width="1.6"/></svg>
          </button>
        </header>
        <div class="dlg-body">${o.body || ''}</div>
        <footer class="dlg-foot">
          ${o.onDelete ? `<button type="button" class="btn ghost danger" data-delete>${esc(o.deleteLabel || 'Delete')}</button>` : ''}
          <span class="spacer"></span>
          ${o.onSubmit ? `<button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">${esc(o.submit || 'Save')}</button>` : `<button type="button" class="btn primary" data-close>${esc(o.closeLabel || 'Done')}</button>`}
        </footer>
      </form>`;
    const form = dlg.querySelector('form');
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const result = await o.onSubmit(UI.read(form), form);
      if (result !== false) dlg.close();
    });
    dlg.querySelectorAll('[data-close]').forEach((b) => (b.onclick = () => dlg.close()));
    const del = dlg.querySelector('[data-delete]');
    if (del)
      del.onclick = () => {
        if (!del.dataset.armed) {
          del.dataset.armed = '1';
          del.textContent = 'Click again to delete';
          return;
        }
        o.onDelete();
        dlg.close();
      };
    if (o.onOpen) o.onOpen(dlg);
    if (!dlg.open) dlg.showModal();
    const first = form.querySelector('.dlg-body input:not([type=checkbox]), .dlg-body textarea, .dlg-body select');
    if (first && !o.noAutofocus) setTimeout(() => first.focus(), 30);
    return dlg;
  };

  UI.close = () => {
    const dlg = document.getElementById('dialog');
    if (dlg.open) dlg.close();
  };

  // Light-dismiss: click on the backdrop closes the dialog.
  document.addEventListener('DOMContentLoaded', () => {
    const dlg = document.getElementById('dialog');
    dlg.addEventListener('mousedown', (e) => {
      if (e.target === dlg) dlg.close();
    });
  });

  UI.avatar = (p, size) => {
    const name = App.M.personName(p);
    return `<span class="av ${p && p.open ? 'open' : ''} ${size || ''}" title="${esc(name)}">${p && p.open && !p.name ? '' : esc(U.initials(name))}</span>`;
  };

  UI.copy = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (_) {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    }
  };
})();
