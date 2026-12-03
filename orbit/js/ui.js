/* ORBIT — small UI toolkit: DOM builder, icons, formatting, dialogs, toasts */
(function () {
  const O = window.ORBIT;
  const UI = (O.ui = {});

  /* ---------- DOM builder: h('div', {class:'x', onclick:fn}, child, 'text') ---------- */
  const PROPS = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'readOnly', 'required']);
  UI.h = function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (PROPS.has(k)) el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
      }
    }
    append(el, kids);
    return el;
  };
  function append(el, kids) {
    for (const k of kids) {
      if (k == null || k === false) continue;
      if (Array.isArray(k)) append(el, k);
      else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k)));
    }
  }
  UI.svg = function svg(tag, attrs, ...kids) {
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, v);
    kids.forEach((c) => c && el.appendChild(c));
    return el;
  };
  const h = UI.h;

  /* ---------- icons (trusted static strings) ---------- */
  const ICONS = {
    home: '<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>',
    swap: '<path d="M7 7h13l-3-3"/><path d="M17 17H4l3 3"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.5-4 3-6 6.5-6s6 2 6.5 6"/><path d="M16 4.5a3.5 3.5 0 010 7M18 14c2 .6 3.3 2.5 3.5 6"/>',
    book: '<path d="M4 4h10a4 4 0 014 4v12H8a4 4 0 01-4-4V4z"/><path d="M8 20V8"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M20 14.5A8.5 8.5 0 019.5 4 8.5 8.5 0 1020 14.5z"/>',
    out: '<path d="M10 4H5v16h5"/><path d="M15 8l4 4-4 4M19 12H9"/>',
    download: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
    upload: '<path d="M12 16V5M7 9l5-5 5 5M5 20h14"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    shield: '<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6l8-3z"/><path d="M9 12l2 2 4-4"/>',
    db: '<ellipse cx="12" cy="6" rx="7.5" ry="3"/><path d="M4.5 6v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3V6"/><path d="M4.5 12v6c0 1.7 3.4 3 7.5 3s7.5-1.3 7.5-3v-6"/>',
    arrowUp: '<path d="M12 19V6M6 11l6-6 6 6"/>',
    arrowDown: '<path d="M12 5v13M6 13l6 6 6-6"/>',
  };
  UI.icon = function (name, size = 18) {
    const s = h('span', { class: 'ico', 'aria-hidden': 'true' });
    s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
    return s;
  };

  /* ---------- brand mark: growth rings with one orbiting dot ---------- */
  UI.logo = function (size = 28) {
    const s = h('span', { class: 'logo', 'aria-hidden': 'true' });
    s.innerHTML = `<svg width="${size}" height="${size}" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3">
      <circle cx="16" cy="16" r="3"/><circle cx="16" cy="16" r="7.5" opacity=".7"/>
      <circle cx="16" cy="16" r="12.5" opacity=".4"/>
      <g class="orbit-dot"><circle cx="16" cy="3.5" r="2.2" fill="var(--accent)" stroke="none"/></g></svg>`;
    return s;
  };

  /* ---------- formatting ---------- */
  const LOCALE = 'en-PH';
  UI.num = (n) => Number(n).toLocaleString(LOCALE);
  UI.money = (n) => (n == null || n === '' ? '—' : '₱' + Number(n).toLocaleString(LOCALE, { minimumFractionDigits: 0, maximumFractionDigits: 2 }));
  UI.date = (v) => new Date(v).toLocaleDateString(LOCALE, { month: 'short', day: 'numeric', year: 'numeric' });
  UI.dateTime = (v) => {
    const d = new Date(v);
    return d.toLocaleDateString(LOCALE, { month: 'short', day: 'numeric' }) + ' · ' +
      d.toLocaleTimeString(LOCALE, { hour: 'numeric', minute: '2-digit' });
  };
  UI.ago = (v) => {
    const s = (Date.now() - new Date(v).getTime()) / 1000;
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' d ago';
    return UI.date(v);
  };
  UI.localInput = (d = new Date()) => {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  UI.today = () => UI.localInput().slice(0, 10);

  /* ---------- small components ---------- */
  UI.pill = (text, tone = 'mute') => h('span', { class: 'pill ' + tone }, h('i'), text);
  UI.statusPill = (s) => UI.pill(s, O.STATUS_TONE[s] || 'mute');
  UI.empty = (msg, sub) => h('div', { class: 'empty' }, UI.logo(44), h('p', null, msg), sub && h('small', null, sub));
  UI.pageHead = (title, sub, ...actions) =>
    h('header', { class: 'page-head' },
      h('div', null, h('h1', null, title), sub && h('p', { class: 'sub' }, sub)),
      h('div', { class: 'actions' }, actions));
  UI.btn = (label, opts = {}) =>
    h('button', { type: opts.type || 'button', class: 'btn ' + (opts.kind || ''), onclick: opts.onclick, disabled: opts.disabled },
      opts.icon && UI.icon(opts.icon, 16), label);
  UI.field = (label, control, hint) =>
    h('label', { class: 'field' }, h('span', { class: 'lbl' }, label), control, hint && h('small', null, hint));
  UI.select = (options, value, attrs = {}) => {
    const s = h('select', attrs);
    options.forEach((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      s.appendChild(h('option', { value: v, selected: String(v) === String(value) }, l));
    });
    return s;
  };

  /* plank glyph: cross-section scaled to the real thickness × width */
  UI.plank = (it) => {
    const k = 5;
    const w = Math.min(34, it.width * k + 4), t = Math.min(26, it.thickness * k + 4);
    return UI.svg('svg', { width: 40, height: 32, viewBox: '0 0 40 32', class: 'plank', 'aria-hidden': 'true' },
      UI.svg('rect', { x: (40 - w) / 2, y: (32 - t) / 2, width: w, height: t, rx: 2, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3 }),
      UI.svg('ellipse', { cx: 20, cy: 16, rx: Math.max(w / 5, 2), ry: Math.max(t / 5, 2), fill: 'none', stroke: 'currentColor', 'stroke-width': 1, opacity: 0.5 }));
  };

  /* ---------- toast ---------- */
  UI.toast = function (msg, tone = 'ok') {
    let box = document.getElementById('toasts');
    if (!box) { box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.appendChild(box); }
    const t = h('div', { class: 'toast ' + tone }, msg);
    box.appendChild(t);
    setTimeout(() => t.classList.add('out'), 3200);
    setTimeout(() => t.remove(), 3700);
  };

  /* ---------- modal dialog ---------- */
  // onSubmit() may return: nothing/true → close, string or string[] → show errors and stay open.
  UI.modal = function ({ title, content, submitLabel = 'Save', cancelLabel = 'Cancel', onSubmit, danger, wide }) {
    const dlg = h('dialog', { class: 'modal' + (wide ? ' wide' : '') });
    const errBox = h('div', { class: 'errors', role: 'alert', hidden: true });
    const form = h('form', { method: 'dialog', novalidate: true },
      h('div', { class: 'modal-head' }, h('h2', null, title),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Close', onclick: () => dlg.close() }, UI.icon('x'))),
      h('div', { class: 'modal-body' }, errBox, content),
      h('div', { class: 'modal-foot' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, cancelLabel),
        onSubmit && h('button', { type: 'submit', class: 'btn ' + (danger ? 'danger' : 'primary') }, submitLabel)));
    let busy = false;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (busy) return;
      busy = true;
      let res;
      try { res = onSubmit ? await onSubmit() : true; } finally { busy = false; }
      if (res === undefined || res === true) { dlg.close(); return; }
      const list = Array.isArray(res) ? res : [res];
      errBox.hidden = false;
      errBox.replaceChildren(...list.map((m) => h('p', null, m)));
      dlg.querySelector('.modal-body').scrollTop = 0;
    });
    dlg.appendChild(form);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    document.body.appendChild(dlg);
    dlg.showModal();
    const first = dlg.querySelector('input:not([type=hidden]):not([readonly]), select, textarea');
    if (first) first.focus();
    return dlg;
  };
  UI.confirm = (title, message, onYes, label = 'Confirm', danger = false) =>
    UI.modal({ title, content: h('p', { class: 'confirm-text' }, message), submitLabel: label, danger, onSubmit: () => { onYes(); return true; } });

  /* ---------- theme ---------- */
  UI.theme = {
    get() { try { return localStorage.getItem('orbit.theme'); } catch (e) { return null; } },
    apply() {
      let t = UI.theme.get();
      if (!t) t = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', t);
      return t;
    },
    toggle() {
      const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('orbit.theme', next); } catch (e) { /* ignore */ }
      document.documentElement.setAttribute('data-theme', next);
      return next;
    },
  };
})();
