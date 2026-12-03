/* ORBIT — views: login, overview, inventory, item detail, movements */
(function () {
  const O = window.ORBIT, UI = O.ui, S = O.store, h = UI.h;
  const V = (O.views = O.views || {});
  const refresh = () => O.render();

  /* ====================================================================
   * Dialogs shared by several pages
   * ==================================================================== */
  V.openItemForm = function (id) {
    const it = id ? S.items().find((x) => x.id === id) : null;
    const f = {
      desc: h('input', { type: 'text', name: 'description', value: it ? it.description : '', placeholder: 'Optional — auto-filled from type and size' }),
      wood: h('input', { type: 'text', name: 'woodType', list: 'wood-types', value: it ? it.woodType : 'Coconut', autocomplete: 'off' }),
      t: h('input', { type: 'number', name: 'thickness', min: '0', step: 'any', inputmode: 'decimal', value: it ? it.thickness : '' }),
      w: h('input', { type: 'number', name: 'width', min: '0', step: 'any', inputmode: 'decimal', value: it ? it.width : '' }),
      l: h('input', { type: 'number', name: 'length', min: '0', step: 'any', inputmode: 'decimal', value: it ? it.length : '' }),
      unit: UI.select(['pcs', 'bundle'], it ? it.unit : 'pcs', { name: 'unit' }),
      price: h('input', { type: 'number', name: 'price', min: '0', step: 'any', inputmode: 'decimal', value: it && it.price != null ? it.price : '' }),
      bf: h('input', { type: 'number', name: 'bf', min: '0', step: 'any', inputmode: 'decimal', value: it && it.bf != null ? it.bf : '' }),
      active: h('input', { type: 'checkbox', checked: it ? it.active : true }),
    };
    const content = h('div', { class: 'form-grid' },
      h('datalist', { id: 'wood-types' }, O.WOOD_SUGGESTIONS.map((w) => h('option', { value: w }))),
      UI.field('Wood type', f.wood),
      UI.field('Unit', f.unit),
      h('div', { class: 'span-2 trio' },
        UI.field('Thickness (in)', f.t), UI.field('Width (in)', f.w), UI.field('Length (ft)', f.l)),
      UI.field('Price per unit (₱)', f.price, 'Applicable price, optional'),
      UI.field('Board-foot value (as entered)', f.bf, 'Typed by hand — ORBIT never calculates it'),
      h('div', { class: 'span-2' }, UI.field('Description', f.desc)),
      it && h('label', { class: 'check span-2' }, f.active, h('span', null, 'Active — shown when recording stock and orders')));
    UI.modal({
      title: it ? 'Edit lumber item' : 'New lumber item', content,
      onSubmit() {
        const r = S.saveItem({
          description: f.desc.value, woodType: f.wood.value, thickness: f.t.value, width: f.w.value,
          length: f.l.value, unit: f.unit.value, price: f.price.value, bf: f.bf.value, active: f.active.checked,
        }, id);
        if (!r.ok) return r.errors;
        UI.toast(it ? 'Item updated' : 'Item added to the catalogue');
        refresh();
        if (!it) location.hash = '#/inventory/' + r.item.id;
      },
    });
  };

  function itemOptions(onlyActive = true) {
    return S.items().filter((i) => i.active || !onlyActive)
      .sort((a, b) => a.woodType.localeCompare(b.woodType) || a.thickness - b.thickness || a.width - b.width || a.length - b.length)
      .map((i) => [i.id, `${i.woodType} · ${S.dimText(i)}`]);
  }

  V.openReceive = function (itemId) {
    const opts = itemOptions();
    if (!opts.length) { UI.toast('Add a lumber item first.', 'bad'); return; }
    const sel = UI.select(opts, itemId || opts[0][0], { name: 'item' });
    const qty = h('input', { type: 'number', min: '1', step: '1', inputmode: 'numeric', placeholder: '0' });
    const when = h('input', { type: 'datetime-local', value: UI.localInput() });
    const note = h('input', { type: 'text', placeholder: 'Supplier, delivery reference… (optional)' });
    const preview = h('p', { class: 'preview' });
    const upd = () => {
      const cur = S.balanceOf(sel.value).onHand, q = Number(qty.value);
      preview.textContent = q > 0 && Number.isInteger(q)
        ? `Recorded balance ${UI.num(cur)} → ${UI.num(cur + q)}`
        : `Recorded balance now ${UI.num(cur)}`;
    };
    [sel, qty].forEach((e) => e.addEventListener('input', upd)); upd();
    UI.modal({
      title: 'Receive stock',
      content: h('div', { class: 'form-grid' },
        h('div', { class: 'span-2' }, UI.field('Lumber item', sel)),
        UI.field('Quantity received (pcs)', qty), UI.field('Date & time', when),
        h('div', { class: 'span-2' }, UI.field('Note / reference', note)),
        h('div', { class: 'span-2' }, preview)),
      submitLabel: 'Save receipt',
      onSubmit() {
        const r = S.addMovement({ itemId: sel.value, type: 'incoming', delta: Number(qty.value), note: note.value, at: when.value });
        if (!r.ok) return r.errors;
        UI.toast(`Recorded +${UI.num(Number(qty.value))} · balance now ${UI.num(r.balance)}`);
        refresh();
      },
    });
  };

  V.openAdjust = function (itemId) {
    const opts = itemOptions(false);
    if (!opts.length) { UI.toast('Add a lumber item first.', 'bad'); return; }
    const sel = UI.select(opts, itemId || opts[0][0]);
    const kind = UI.select([['adjustment', 'Adjustment (count correction, damage…)'], ['cutting', 'Cutting adjustment']], 'adjustment');
    const dir = UI.select([['-1', 'Remove from record'], ['1', 'Add to record']], '-1');
    const qty = h('input', { type: 'number', min: '1', step: '1', inputmode: 'numeric', placeholder: '0' });
    const note = h('textarea', { rows: '2', placeholder: 'Why is this adjustment needed? (required)' });
    const preview = h('p', { class: 'preview' });
    const upd = () => {
      const cur = S.balanceOf(sel.value).onHand, q = Number(qty.value) * Number(dir.value);
      preview.textContent = Number(qty.value) > 0 && Number.isInteger(Number(qty.value))
        ? `Resulting recorded quantity: ${UI.num(cur)} → ${UI.num(cur + q)}`
        : `Recorded balance now ${UI.num(cur)}`;
    };
    [sel, dir, qty].forEach((e) => e.addEventListener('input', upd)); upd();
    UI.modal({
      title: 'Adjust stock',
      content: h('div', { class: 'form-grid' },
        h('div', { class: 'span-2' }, UI.field('Lumber item', sel)),
        h('div', { class: 'span-2' }, UI.field('Type', kind, 'Cutting changes are entered by hand until the owner confirms the workflow.')),
        UI.field('Direction', dir), UI.field('Quantity (pcs)', qty),
        h('div', { class: 'span-2' }, UI.field('Note', note)),
        h('div', { class: 'span-2' }, preview)),
      submitLabel: 'Save adjustment',
      onSubmit() {
        const r = S.addMovement({ itemId: sel.value, type: kind.value, delta: Number(qty.value) * Number(dir.value), note: note.value });
        if (!r.ok) return r.errors;
        UI.toast(`Adjustment recorded · balance now ${UI.num(r.balance)}`);
        refresh();
      },
    });
  };

  /* ====================================================================
   * Login
   * ==================================================================== */
  V.login = function () {
    const user = h('input', { type: 'text', autocomplete: 'username', placeholder: 'Username', autofocus: true });
    const pass = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password' });
    const err = h('p', { class: 'form-error', role: 'alert', hidden: true });
    const notice = h('p', { class: 'form-notice', role: 'status', hidden: !O.loginNotice }, O.loginNotice || '');
    O.loginNotice = '';
    // A small arithmetic challenge reduces casual automated submissions in this
    // static prototype. Production deployments should use server-verified CAPTCHA.
    const captchaLabel = h('span', { class: 'captcha-question' });
    const captchaAnswer = h('input', { type: 'number', inputmode: 'numeric', autocomplete: 'off', placeholder: 'Answer', required: true });
    let captchaExpected = 0;
    const refreshCaptcha = () => {
      const a = 2 + Math.floor(Math.random() * 8), b = 1 + Math.floor(Math.random() * 8);
      captchaExpected = a + b;
      captchaLabel.textContent = `${a} + ${b} = ?`;
      captchaAnswer.value = '';
    };
    refreshCaptcha();
    let busy = false;
    const form = h('form', { class: 'login-card', novalidate: true,
      async onsubmit(e) {
        e.preventDefault();
        if (busy) return;
        err.hidden = true; notice.hidden = true;
        if (!user.value.trim() || !pass.value) { err.hidden = false; err.textContent = 'Enter your username and password.'; return; }
        if (captchaAnswer.value === '' || Number(captchaAnswer.value) !== captchaExpected) {
          err.hidden = false; err.textContent = 'CAPTCHA answer is incorrect. Please try again.';
          refreshCaptcha(); captchaAnswer.focus(); return;
        }
        busy = true;
        const r = await S.login(user.value, pass.value);
        busy = false;
        if (!r.ok) { err.hidden = false; err.textContent = r.errors[0]; pass.value = ''; refreshCaptcha(); pass.focus(); return; }
        if (O.idle) O.idle.last = Date.now();
        location.hash = '#/';
        refresh();
      } },
      h('div', { class: 'brand-lg' }, UI.logo(40), h('div', null, h('h1', null, 'ORBIT'), h('p', null, 'Andrei Cocolumber · Lumber inventory & orders'))),
      notice, UI.field('Username', user), UI.field('Password', pass),
      h('div', { class: 'field captcha-field' }, h('span', { class: 'lbl' }, 'Security check'), h('div', { class: 'captcha-row' }, captchaLabel, captchaAnswer),
        h('button', { type: 'button', class: 'link captcha-refresh', onclick: refreshCaptcha }, 'New challenge')), err,
      h('button', { class: 'btn primary block', type: 'submit' }, 'Sign in'),
      h('details', { class: 'demo' },
        h('summary', null, 'Prototype demo accounts'),
        [['owner', 'owner123', 'Business Owner'], ['cashier', 'cashier123', 'Cashier'], ['stock', 'stock123', 'Stock Staff']].map(([u, p, r]) =>
          h('button', { type: 'button', class: 'demo-row', onclick() { user.value = u; pass.value = p; pass.focus(); } },
            h('b', null, r), h('span', null, `${u} / ${p}`)))));
    const rings = h('div', { class: 'login-rings', 'aria-hidden': 'true' });
    for (let i = 1; i <= 7; i++) rings.appendChild(h('i', { style: `--n:${i}` }));
    return h('main', { class: 'login' }, rings, form,
      h('p', { class: 'login-foot' }, 'CSC 106 · Team ORBIT · Prototype — data stays in this browser'));
  };

  /* ====================================================================
   * Overview (FR-014)
   * ==================================================================== */
  function ringChart(rows) {
    const size = 232, c = size / 2, sw = 9, gap = 15, r0 = 104, sweep = 0.75;
    const max = Math.max(...rows.map((r) => r.value), 1);
    const kids = [];
    rows.forEach((r, i) => {
      const rad = r0 - i * gap, C = 2 * Math.PI * rad;
      const common = { cx: c, cy: c, r: rad, fill: 'none', 'stroke-width': sw, 'stroke-linecap': 'round', transform: `rotate(-90 ${c} ${c})` };
      kids.push(UI.svg('circle', { ...common, class: 'ring-track', 'stroke-dasharray': `${C * sweep} ${C}` }));
      kids.push(UI.svg('circle', { ...common, class: 'ring-val ring-' + i, 'stroke-dasharray': `${Math.max((r.value / max) * C * sweep, 0.5)} ${C}` }));
    });
    return UI.svg('svg', { viewBox: `0 0 ${size} ${size}`, class: 'ring-chart', role: 'img', 'aria-label': 'Recorded quantity for the six largest stocks' }, ...kids);
  }

  V.dashboard = function () {
    const items = S.items().filter((i) => i.active), bal = S.balances();
    const seeInv = S.can('inventory.view'), seeOrd = S.can('orders.view');
    const orders = S.orders(), u = S.currentUser();
    const hr = new Date().getHours();
    const greet = hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const total = items.reduce((s, i) => s + Math.max(bal[i.id].onHand, 0), 0);
    const open = orders.filter((o) => ['Confirmed', 'In preparation', 'Ready'].includes(o.status));
    const unpaid = orders.filter((o) => o.status !== 'Cancelled' && o.payment !== 'Paid');

    const tiles = h('section', { class: 'tiles' },
      seeInv && tile(UI.num(total), 'pieces on record', 'across ' + items.length + ' lumber items'),
      seeOrd && tile(String(open.length), 'open orders', 'confirmed, in preparation or ready'),
      seeOrd && tile(String(unpaid.length), 'awaiting payment', 'unpaid or partially paid'));
    function tile(big, label, sub) {
      return h('div', { class: 'tile' }, h('b', null, big), h('span', null, label), h('small', null, sub));
    }

    let rings = null;
    if (seeInv) {
      const top = items.map((i) => ({ it: i, value: bal[i.id].onHand })).filter((r) => r.value > 0)
        .sort((a, b) => b.value - a.value).slice(0, 6);
      rings = h('section', { class: 'panel rings' },
        h('h2', null, 'Largest recorded stocks'),
        top.length ? h('div', { class: 'rings-body' }, ringChart(top),
          h('ol', { class: 'legend' }, top.map((r, i) =>
            h('li', null, h('i', { class: 'sw ring-bg-' + i }), h('a', { href: '#/inventory/' + r.it.id }, S.dimText(r.it)),
              h('span', null, UI.num(r.value))))))
          : UI.empty('No recorded stock yet', 'Receive stock to see it here.'));
    }

    let ordersPanel = null;
    if (seeOrd) {
      const counts = O.STATUS.order.map((s) => [s, orders.filter((o) => o.status === s).length]);
      const totalO = counts.reduce((s, c) => s + c[1], 0);
      const recent = open.slice().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 4);
      ordersPanel = h('section', { class: 'panel' },
        h('div', { class: 'panel-head' }, h('h2', null, 'Orders'), h('a', { href: '#/orders', class: 'link' }, 'View all')),
        totalO ? [
          h('div', { class: 'seg' }, counts.filter((c) => c[1]).map(([s, n]) =>
            h('i', { class: 'tone-' + O.STATUS_TONE[s], style: `flex:${n}`, title: `${s}: ${n}` }))),
          h('ul', { class: 'seg-legend' }, counts.map(([s, n]) => h('li', null, h('i', { class: 'sw tone-' + O.STATUS_TONE[s] }), s, h('b', null, n)))),
        ] : UI.empty('No orders yet'),
        recent.length ? h('div', { class: 'mini-list' }, recent.map((o) =>
          h('a', { class: 'mini', href: '#/orders/' + o.id },
            h('div', null, h('strong', null, o.customer), h('small', null, o.ref + ' · ' + UI.date(o.date))),
            UI.statusPill(o.payment)))) : null);
    }

    let recentMoves = null;
    if (seeInv) {
      const last = S.movements().slice().sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 6);
      recentMoves = h('section', { class: 'panel span-all' },
        h('div', { class: 'panel-head' }, h('h2', null, 'Recent stock movements'), h('a', { href: '#/movements', class: 'link' }, 'Open ledger')),
        h('div', { class: 'timeline' }, last.map((m) => {
          const it = S.items().find((x) => x.id === m.itemId);
          return h('div', { class: 'tl' }, h('i', { class: m.delta > 0 ? 'in' : 'out' }),
            h('div', null, h('strong', null, `${m.delta > 0 ? '+' : '−'}${UI.num(Math.abs(m.delta))} pcs · `, it ? S.dimText(it) : 'Removed item'),
              h('small', null, `${O.MOVE[m.type]} · ${S.userName(m.userId)} · ${UI.ago(m.at)}`)));
        })));
    }

    return h('div', { class: 'page' },
      UI.pageHead(`${greet}, ${u.name.split(' ')[0]}`,
        new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })),
      tiles,
      h('div', { class: 'dash-grid' }, rings, ordersPanel, recentMoves),
      h('p', { class: 'note' }, 'Quantities are recorded balances built from saved movements. They are not a guarantee of physical stock — reconcile with a physical count.'));
  };

  /* ====================================================================
   * Inventory list (FR-001, 003, 012)
   * ==================================================================== */
  const norm = (s) => String(s).toLowerCase().replace(/[×*]/g, 'x').replace(/[″"”'′\s]/g, '');

  V.inventory = function () {
    const st = { q: '', type: '', len: '', inactive: false };
    const rules = S.rules();
    const all = S.items();
    const types = [...new Set(all.map((i) => i.woodType))].sort();
    const lens = [...new Set(all.map((i) => i.length))].sort((a, b) => a - b);
    const q = h('input', { type: 'search', placeholder: 'Search size or type — try 2x3', 'aria-label': 'Search inventory' });
    const tsel = UI.select([['', 'All wood types'], ...types], '', { 'aria-label': 'Wood type' });
    const lsel = UI.select([['', 'Any length'], ...lens.map((l) => [String(l), `${l}′ long`])], '', { 'aria-label': 'Length' });
    const inact = h('input', { type: 'checkbox' });
    const body = h('div', { class: 'rows' });
    const count = h('span', { class: 'count' });
    const cols = rules.reserveOpenOrders ? 'inv-5' : 'inv-4';

    function draw() {
      const bal = S.balances();
      const nq = norm(st.q);
      const rows = all.filter((i) => (st.inactive || i.active) &&
        (!st.type || i.woodType === st.type) && (!st.len || String(i.length) === st.len) &&
        (!nq || norm(`${i.description}${i.woodType}${S.dimKey(i)}`).includes(nq)))
        .sort((a, b) => a.woodType.localeCompare(b.woodType) || a.thickness - b.thickness || a.width - b.width || a.length - b.length);
      const max = Math.max(...rows.map((r) => bal[r.id].onHand), 1);
      count.textContent = `${rows.length} of ${all.filter((i) => st.inactive || i.active).length} items`;
      body.replaceChildren(
        h('div', { class: 'row head ' + cols },
          h('span', null, 'Item'), h('span', { class: 'r' }, 'On hand'),
          rules.reserveOpenOrders && h('span', { class: 'r' }, 'Available'),
          h('span', { class: 'r hide-sm' }, 'Board-ft'), h('span', { class: 'r hide-sm' }, 'Price')),
        ...(rows.length ? rows.map((i) => {
          const b = bal[i.id];
          return h('a', { class: 'row link-row ' + cols + (i.active ? '' : ' inactive'), href: '#/inventory/' + i.id },
            h('span', { class: 'c-item' }, UI.plank(i),
              h('span', null, h('strong', null, S.dimText(i)), h('small', null, i.woodType + (i.active ? '' : ' · inactive')))),
            h('span', { class: 'r qty' + (b.onHand < 0 ? ' neg' : '') }, UI.num(b.onHand), ' ', h('small', null, i.unit),
              h('span', { class: 'bar' }, h('i', { style: `width:${Math.max(b.onHand, 0) / max * 100}%` }))),
            rules.reserveOpenOrders && h('span', { class: 'r qty' + (b.available < 0 ? ' neg' : '') }, UI.num(b.available)),
            h('span', { class: 'r hide-sm muted' }, i.bf != null ? UI.num(i.bf) : '—'),
            h('span', { class: 'r hide-sm muted' }, UI.money(i.price)));
        }) : [UI.empty('No lumber matches', 'Try a different size or clear the filters.')]));
    }
    q.addEventListener('input', () => { st.q = q.value; draw(); });
    tsel.addEventListener('change', () => { st.type = tsel.value; draw(); });
    lsel.addEventListener('change', () => { st.len = lsel.value; draw(); });
    inact.addEventListener('change', () => { st.inactive = inact.checked; draw(); });
    draw();

    return h('div', { class: 'page' },
      UI.pageHead('Inventory', 'Recorded quantities by wood type and dimensions.',
        S.can('stock.receive') && UI.btn('Receive stock', { icon: 'arrowDown', onclick: () => V.openReceive() }),
        S.can('item.manage') && UI.btn('New item', { icon: 'plus', kind: 'primary', onclick: () => V.openItemForm() })),
      h('div', { class: 'filters' }, h('div', { class: 'search' }, UI.icon('search', 16), q), tsel, lsel,
        h('label', { class: 'check' }, inact, h('span', null, 'Show inactive')), count),
      body,
      !rules.reserveOpenOrders && h('p', { class: 'note' }, 'Available quantity equals on-hand until the owner confirms a reservation rule (Admin → Business rules).'));
  };

  /* ====================================================================
   * Movement helpers
   * ==================================================================== */
  function withRunning(moves) {
    const sorted = moves.slice().sort((a, b) => new Date(a.at) - new Date(b.at) || a.id.localeCompare(b.id, undefined, { numeric: true }));
    const run = {};
    return sorted.map((m) => { run[m.itemId] = (run[m.itemId] || 0) + m.delta; return { ...m, after: run[m.itemId] }; }).reverse();
  }
  const delta = (d) => h('span', { class: 'delta ' + (d > 0 ? 'up' : 'down') }, (d > 0 ? '+' : '−') + UI.num(Math.abs(d)));
  const moveTone = { opening: 'mute', incoming: 'ok', adjustment: 'warn', cutting: 'warn', release: 'info' };

  /* ====================================================================
   * Item detail (FR-001, 004, 005, 015)
   * ==================================================================== */
  V.item = function (id) {
    const it = S.items().find((x) => x.id === id);
    if (!it) return h('div', { class: 'page' }, UI.empty('That lumber item does not exist.'), h('a', { href: '#/inventory', class: 'link' }, 'Back to inventory'));
    const b = S.balanceOf(id), rules = S.rules();
    const moves = withRunning(S.movements().filter((m) => m.itemId === id));
    const stat = (k, v, sub) => h('div', { class: 'stat' }, h('span', null, k), h('b', null, v), sub && h('small', null, sub));
    return h('div', { class: 'page' },
      h('a', { href: '#/inventory', class: 'back' }, UI.icon('back', 16), 'Inventory'),
      UI.pageHead(S.dimText(it), `${it.woodType} lumber${it.active ? '' : ' · inactive'}`,
        S.can('stock.receive') && it.active && UI.btn('Receive', { icon: 'arrowDown', onclick: () => V.openReceive(id) }),
        S.can('stock.adjust') && UI.btn('Adjust', { icon: 'swap', onclick: () => V.openAdjust(id) }),
        S.can('item.manage') && UI.btn('Edit', { icon: 'edit', onclick: () => V.openItemForm(id) })),
      h('section', { class: 'stats' },
        stat('Recorded on hand', UI.num(b.onHand) + ' ' + it.unit, 'Sum of saved movements'),
        rules.reserveOpenOrders
          ? stat('Available', UI.num(b.available), `${UI.num(b.committed)} on open orders`)
          : stat('Available', UI.num(b.available), 'Reservation rule pending'),
        stat('Board-foot value', it.bf != null ? UI.num(it.bf) : '—', 'As entered by hand'),
        stat('Price', UI.money(it.price), 'per ' + it.unit)),
      h('section', { class: 'panel' },
        h('h2', null, 'Movement history'),
        moves.length ? h('div', { class: 'rows' },
          h('div', { class: 'row head mv-4' }, h('span', null, 'When / who'), h('span', null, 'Movement'), h('span', { class: 'r' }, 'Change'), h('span', { class: 'r hide-sm' }, 'Balance')),
          moves.map((m) => h('div', { class: 'row mv-4' },
            h('span', null, h('strong', null, UI.dateTime(m.at)), h('small', null, S.userName(m.userId))),
            h('span', null, UI.pill(O.MOVE[m.type], moveTone[m.type]), m.note && h('small', { class: 'note-line' }, m.note)),
            h('span', { class: 'r' }, delta(m.delta)),
            h('span', { class: 'r hide-sm muted' }, UI.num(m.after)))))
          : UI.empty('No movements yet')));
  };

  /* ====================================================================
   * Movements ledger (FR-005, 015)
   * ==================================================================== */
  V.movements = function () {
    const st = { type: '', item: '', q: '' };
    const tsel = UI.select([['', 'All movement types'], ...Object.entries(O.MOVE)], '');
    const isel = UI.select([['', 'All items'], ...itemOptions(false)], '');
    const q = h('input', { type: 'search', placeholder: 'Search notes or people', 'aria-label': 'Search movements' });
    const body = h('div', { class: 'rows' });
    const count = h('span', { class: 'count' });
    const all = withRunning(S.movements());
    function draw() {
      const nq = st.q.trim().toLowerCase();
      const rows = all.filter((m) => (!st.type || m.type === st.type) && (!st.item || m.itemId === st.item) &&
        (!nq || (m.note + ' ' + S.userName(m.userId)).toLowerCase().includes(nq)));
      count.textContent = `${rows.length} movement${rows.length === 1 ? '' : 's'}`;
      body.replaceChildren(
        h('div', { class: 'row head mv-5' }, h('span', null, 'When / who'), h('span', null, 'Item'), h('span', { class: 'hide-sm' }, 'Type'), h('span', { class: 'r' }, 'Change'), h('span', { class: 'r hide-sm' }, 'Balance')),
        ...(rows.length ? rows.slice(0, 200).map((m) => {
          const it = S.items().find((x) => x.id === m.itemId);
          return h('div', { class: 'row mv-5' },
            h('span', null, h('strong', null, UI.dateTime(m.at)), h('small', null, S.userName(m.userId))),
            h('span', null, it ? h('a', { href: '#/inventory/' + it.id, class: 'link strong' }, S.dimText(it)) : '—', m.note && h('small', { class: 'note-line' }, m.note)),
            h('span', { class: 'hide-sm' }, UI.pill(O.MOVE[m.type], moveTone[m.type])),
            h('span', { class: 'r' }, delta(m.delta)),
            h('span', { class: 'r hide-sm muted' }, UI.num(m.after)));
        }) : [UI.empty('No movements match')]));
    }
    tsel.addEventListener('change', () => { st.type = tsel.value; draw(); });
    isel.addEventListener('change', () => { st.item = isel.value; draw(); });
    q.addEventListener('input', () => { st.q = q.value; draw(); });
    draw();
    return h('div', { class: 'page' },
      UI.pageHead('Movements', 'Every change to recorded stock, with who made it and when.',
        S.can('stock.receive') && UI.btn('Receive stock', { icon: 'arrowDown', onclick: () => V.openReceive() }),
        S.can('stock.adjust') && UI.btn('Adjust stock', { icon: 'swap', kind: 'primary', onclick: () => V.openAdjust() })),
      h('div', { class: 'filters' }, h('div', { class: 'search' }, UI.icon('search', 16), q), tsel, isel, count),
      body);
  };
})();
