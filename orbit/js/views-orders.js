/* ORBIT — views: orders, new order, order detail, admin, project */
(function () {
  const O = window.ORBIT, UI = O.ui, S = O.store, h = UI.h;
  const V = (O.views = O.views || {});
  const refresh = () => O.render();
  const orderTotal = (o) => o.items.reduce((s, li) => s + li.qty * (li.price || 0), 0);
  const itemById = (id) => S.items().find((x) => x.id === id);
  const lineLabel = (li) => (li.dims ? `${li.desc} · ${li.dims}` : li.desc);

  /* ====================================================================
   * Orders list (FR-008, 013)
   * ==================================================================== */
  V.orders = function () {
    const st = { q: '', status: '', payment: '', ful: '' };
    const q = h('input', { type: 'search', placeholder: 'Search reference or customer', 'aria-label': 'Search orders' });
    const ssel = UI.select([['', 'Any order status'], ...O.STATUS.order], '', { 'aria-label': 'Order status' });
    const psel = UI.select([['', 'Any payment'], ...O.STATUS.payment], '', { 'aria-label': 'Payment status' });
    const fsel = UI.select([['', 'Any release'], ...O.STATUS.fulfillment], '', { 'aria-label': 'Release status' });
    const body = h('div', { class: 'rows' });
    const count = h('span', { class: 'count' });
    function draw() {
      const nq = st.q.trim().toLowerCase();
      const rows = S.orders().filter((o) => (!st.status || o.status === st.status) && (!st.payment || o.payment === st.payment) &&
        (!st.ful || o.fulfillment === st.ful) && (!nq || (o.ref + ' ' + o.customer).toLowerCase().includes(nq)))
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      count.textContent = `${rows.length} order${rows.length === 1 ? '' : 's'}`;
      body.replaceChildren(
        h('div', { class: 'row head ord-4' }, h('span', null, 'Order'), h('span', { class: 'hide-sm' }, 'Items'), h('span', { class: 'r' }, 'Total'), h('span', null, 'Status')),
        ...(rows.length ? rows.map((o) => h('a', { class: 'row link-row ord-4', href: '#/orders/' + o.id },
          h('span', null, h('strong', null, o.customer), h('small', null, `${o.ref} · ${UI.date(o.date)} · ${o.mode}`)),
          h('span', { class: 'hide-sm muted' }, o.items.length + (o.items.length === 1 ? ' line' : ' lines') + ' · ' + UI.num(o.items.reduce((s, l) => s + l.qty, 0)) + ' pcs'),
          h('span', { class: 'r' }, UI.money(orderTotal(o))),
          h('span', { class: 'pills' }, UI.statusPill(o.status), UI.statusPill(o.payment), o.fulfillment !== 'Pending' && UI.statusPill(o.fulfillment))))
          : [UI.empty('No orders match', 'Adjust the filters or record a new order.')]));
    }
    q.addEventListener('input', () => { st.q = q.value; draw(); });
    ssel.addEventListener('change', () => { st.status = ssel.value; draw(); });
    psel.addEventListener('change', () => { st.payment = psel.value; draw(); });
    fsel.addEventListener('change', () => { st.ful = fsel.value; draw(); });
    draw();
    return h('div', { class: 'page' },
      UI.pageHead('Orders', 'Confirmed customer orders and where each one stands.',
        S.can('order.create') && UI.btn('New order', { icon: 'plus', kind: 'primary', onclick: () => { location.hash = '#/orders/new'; } })),
      h('div', { class: 'filters' }, h('div', { class: 'search' }, UI.icon('search', 16), q), ssel, psel, fsel, count),
      body);
  };

  /* ====================================================================
   * New order (FR-007, 008)
   * ==================================================================== */
  V.newOrder = function () {
    if (!S.can('order.create')) return V.denied();
    const f = {
      customer: h('input', { type: 'text', placeholder: 'Customer name', autocomplete: 'off' }),
      date: h('input', { type: 'date', value: UI.today() }),
      address: h('textarea', { rows: '2', placeholder: 'Delivery address' }),
      note: h('input', { type: 'text', placeholder: 'Optional note' }),
      payment: UI.select(O.STATUS.payment, 'Unpaid'),
    };
    let mode = 'Pickup';
    const addrField = UI.field('Delivery address', f.address);
    addrField.hidden = true;
    const modeBtns = ['Pickup', 'Delivery'].map((m) =>
      h('button', { type: 'button', class: 'seg-btn' + (m === mode ? ' on' : ''), onclick() {
        mode = m; modeBtns.forEach((b) => b.classList.toggle('on', b.textContent === m)); addrField.hidden = m !== 'Delivery';
      } }, m));

    let seq = 0;
    const lines = [];
    const addLine = () => lines.push({ key: ++seq, itemId: '', desc: '', dims: '', qty: '', price: '' });
    addLine();
    const linesBox = h('div', { class: 'lines' });
    const totalEl = h('b', null, '₱0');
    const calc = () => { totalEl.textContent = UI.money(lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0)); };
    const opts = [['', 'Select lumber…'], ...S.items().filter((i) => i.active)
      .sort((a, b) => a.thickness - b.thickness || a.width - b.width || a.length - b.length)
      .map((i) => [i.id, `${S.dimText(i)} · ${i.woodType}`]), ['custom', 'Custom item (not in catalogue)']];

    function drawLines() {
      linesBox.replaceChildren(...lines.map((ln, idx) => {
        const hint = h('small', { class: 'hint' });
        const upHint = () => {
          const it = itemById(ln.itemId);
          if (!it) { hint.textContent = ''; hint.className = 'hint'; return; }
          const avail = S.balanceOf(it.id).available, q = Number(ln.qty);
          hint.textContent = `Recorded available: ${UI.num(avail)} ${it.unit}` + (q > avail ? ' — more than recorded' : '');
          hint.className = 'hint' + (q > avail ? ' warn' : '');
        };
        const sel = UI.select(opts, ln.itemId || (ln.custom ? 'custom' : ''), { 'aria-label': `Line ${idx + 1} lumber` });
        sel.addEventListener('change', () => {
          ln.custom = sel.value === 'custom';
          ln.itemId = ln.custom ? '' : sel.value;
          const it = itemById(ln.itemId);
          if (it && it.price != null) ln.price = it.price;
          drawLines(); calc();
        });
        const qty = h('input', { type: 'number', min: '1', step: '1', inputmode: 'numeric', placeholder: 'Qty', value: ln.qty, 'aria-label': 'Quantity' });
        qty.addEventListener('input', () => { ln.qty = qty.value; upHint(); calc(); });
        const price = h('input', { type: 'number', min: '0', step: 'any', inputmode: 'decimal', placeholder: 'Price ₱', value: ln.price, 'aria-label': 'Unit price' });
        price.addEventListener('input', () => { ln.price = price.value; calc(); });
        const desc = h('input', { type: 'text', placeholder: 'Describe the lumber', value: ln.desc, 'aria-label': 'Custom description' });
        desc.addEventListener('input', () => { ln.desc = desc.value; });
        const dims = h('input', { type: 'text', placeholder: 'Dimensions, e.g. 2″ × 3″ × 9′', value: ln.dims, 'aria-label': 'Custom dimensions' });
        dims.addEventListener('input', () => { ln.dims = dims.value; });
        upHint();
        return h('div', { class: 'line' },
          h('div', { class: 'line-main' }, sel, qty, price,
            lines.length > 1 && h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'Remove line', onclick() { lines.splice(idx, 1); drawLines(); calc(); } }, UI.icon('x', 16))),
          ln.custom && h('div', { class: 'line-custom' }, desc, dims), hint);
      }));
    }
    drawLines();

    const err = h('div', { class: 'errors', role: 'alert', hidden: true });
    function submit() {
      const r = S.createOrder({
        customer: f.customer.value, date: f.date.value, mode, address: f.address.value, note: f.note.value, payment: f.payment.value,
        lines: lines.map((l) => ({ itemId: l.itemId, desc: l.desc, dims: l.dims, qty: l.qty, price: l.price })),
      });
      if (!r.ok) { err.hidden = false; err.replaceChildren(...r.errors.map((m) => h('p', null, m))); err.scrollIntoView({ block: 'nearest' }); return; }
      UI.toast(`${r.order.ref} recorded`);
      location.hash = '#/orders/' + r.order.id;
    }

    return h('div', { class: 'page narrow' },
      h('a', { href: '#/orders', class: 'back' }, UI.icon('back', 16), 'Orders'),
      UI.pageHead('New order', 'Record a confirmed order. Inquiries are not orders.'),
      err,
      h('form', { class: 'sheet', novalidate: true, onsubmit(e) { e.preventDefault(); submit(); } },
        h('div', { class: 'form-grid' },
          UI.field('Customer', f.customer), UI.field('Order date', f.date),
          h('div', { class: 'field' }, h('span', { class: 'lbl' }, 'Release by'), h('div', { class: 'seg-group' }, modeBtns)),
          UI.field('Payment so far', f.payment, 'Payment may happen before or during delivery'),
          h('div', { class: 'span-2' }, addrField)),
        h('h2', { class: 'sub-h' }, 'Lumber'),
        linesBox,
        UI.btn('Add another line', { icon: 'plus', kind: 'ghost', onclick() { addLine(); drawLines(); } }),
        h('div', { class: 'span-2 mt' }, UI.field('Note', f.note)),
        h('div', { class: 'sheet-foot' }, h('div', { class: 'total' }, h('span', null, 'Order total'), totalEl),
          h('div', { class: 'actions' }, UI.btn('Cancel', { kind: 'ghost', onclick: () => { location.hash = '#/orders'; } }),
            h('button', { class: 'btn primary', type: 'submit' }, 'Record order')))),
      h('p', { class: 'note' }, 'Orders are accepted only when linked stock is available. Undelivered orders reserve their quantities; stock is deducted once when marked Delivered.'));
  };

  /* ====================================================================
   * Order detail (FR-009, 010, 011)
   * ==================================================================== */
  function openStatus(o) {
    const sel = {
      status: UI.select(O.STATUS.order, o.status), payment: UI.select(O.STATUS.payment, o.payment),
      fulfillment: UI.select(O.STATUS.fulfillment, o.fulfillment),
    };
    const note = h('input', { type: 'text', placeholder: 'Optional — e.g. “paid half in cash”' });
    UI.modal({
      title: `Update ${o.ref}`,
      content: h('div', { class: 'form-grid' },
        UI.field('Order status', sel.status), UI.field('Payment', sel.payment),
        UI.field('Release / delivery', sel.fulfillment), UI.field('Note', note),
        !o.deducted && h('p', { class: 'preview span-2' }, 'Stock is checked before delivery. Marking this order Delivered deducts its linked items exactly once.')),
      submitLabel: 'Save status',
      onSubmit() {
        const r = S.updateOrderStatus(o.id, { status: sel.status.value, payment: sel.payment.value, fulfillment: sel.fulfillment.value }, note.value);
        if (!r.ok) return r.errors;
        UI.toast('Status saved');
        (r.warnings || []).forEach((w) => UI.toast(w, 'bad'));
        refresh();
      },
    });
  }

  V.order = function (id) {
    const o = S.orders().find((x) => x.id === id);
    if (!o) return h('div', { class: 'page' }, UI.empty('That order does not exist.'), h('a', { href: '#/orders', class: 'link' }, 'Back to orders'));
    const trio = (k, s) => h('div', { class: 'trio-cell' }, h('span', null, k), UI.statusPill(s));
    const fieldNames = { created: 'Order recorded', status: 'Order status', payment: 'Payment', fulfillment: 'Release / delivery' };
    return h('div', { class: 'page' },
      h('a', { href: '#/orders', class: 'back' }, UI.icon('back', 16), 'Orders'),
      UI.pageHead(o.customer, o.ref, S.can('order.status') && UI.btn('Update status', { icon: 'edit', kind: 'primary', onclick: () => openStatus(o) })),
      h('section', { class: 'stats three' }, trio('Order', o.status), trio('Payment', o.payment), trio('Release', o.fulfillment)),
      h('section', { class: 'panel meta' },
        h('div', null, h('span', null, 'Order date'), h('b', null, UI.date(o.date))),
        h('div', null, h('span', null, o.mode === 'Delivery' ? 'Deliver to' : 'Release'), h('b', null, o.mode === 'Delivery' ? o.address : 'Customer pickup')),
        h('div', null, h('span', null, 'Recorded by'), h('b', null, `${S.userName(o.createdBy)} · ${UI.dateTime(o.createdAt)}`)),
        o.note && h('div', null, h('span', null, 'Note'), h('b', null, o.note))),
      h('section', { class: 'panel' }, h('h2', null, 'Lumber'),
        h('div', { class: 'rows' },
          h('div', { class: 'row head ln-4' }, h('span', null, 'Item'), h('span', { class: 'r' }, 'Qty'), h('span', { class: 'r hide-sm' }, 'Price'), h('span', { class: 'r' }, 'Line')),
          o.items.map((li) => h('div', { class: 'row ln-4' },
            h('span', null, itemById(li.itemId) ? h('a', { class: 'link strong', href: '#/inventory/' + li.itemId }, lineLabel(li)) : h('strong', null, lineLabel(li))),
            h('span', { class: 'r' }, UI.num(li.qty)), h('span', { class: 'r hide-sm muted' }, UI.money(li.price)),
            h('span', { class: 'r' }, UI.money(li.qty * (li.price || 0))))),
          h('div', { class: 'row ln-4 foot' }, h('span', null, 'Total'), h('span'), h('span', { class: 'hide-sm' }), h('span', { class: 'r' }, h('b', null, UI.money(orderTotal(o))))))),
      h('section', { class: 'panel' }, h('h2', null, 'Status history'),
        h('div', { class: 'timeline' }, o.history.slice().reverse().map((e) =>
          h('div', { class: 'tl' }, h('i', { class: 'in' }),
            h('div', null,
              h('strong', null, e.field === 'created' ? 'Order recorded' : `${fieldNames[e.field]}: ${e.from} → ${e.to}`),
              h('small', null, `${S.userName(e.by)} · ${UI.dateTime(e.at)}${e.note && e.field !== 'created' ? ' · ' + e.note : ''}`)))))),
      h('p', { class: 'note' }, 'ORBIT records payment status only — it does not process payments.'));
  };

  /* ====================================================================
   * Admin: users, permissions, rules, data
   * ==================================================================== */
  let adminTab = 'users';

  function openUser(id) {
    const u = id ? S.users().find((x) => x.id === id) : null;
    const me = S.currentUser();
    const f = {
      name: h('input', { type: 'text', value: u ? u.name : '' }),
      username: h('input', { type: 'text', value: u ? u.username : '', readOnly: !!u, autocomplete: 'off' }),
      password: h('input', { type: 'password', autocomplete: 'new-password', placeholder: u ? 'Leave blank to keep current' : 'At least 6 characters' }),
      role: UI.select(Object.entries(O.ROLES), u ? u.role : 'cashier', { disabled: !!(u && u.id === me.id) }),
      active: h('input', { type: 'checkbox', checked: u ? u.active : true, disabled: !!(u && u.id === me.id) }),
    };
    UI.modal({
      title: u ? 'Edit user' : 'Add user',
      content: h('div', { class: 'form-grid' },
        UI.field('Full name', f.name), UI.field('Username', f.username),
        UI.field(u ? 'New password' : 'Password', f.password), UI.field('Role', f.role),
        u && h('label', { class: 'check span-2' }, f.active, h('span', null, 'Active — can sign in'))),
      async onSubmit() {
        const r = await (u
          ? S.updateUser(u.id, { name: f.name.value, role: f.role.value, active: f.active.checked, password: f.password.value })
          : S.addUser({ name: f.name.value, username: f.username.value, password: f.password.value, role: f.role.value }));
        if (!r.ok) return r.errors;
        UI.toast(u ? 'User updated' : 'User added');
        refresh();
      },
    });
  }

  function usersTab() {
    return h('div', null,
      h('div', { class: 'rows' },
        h('div', { class: 'row head usr-4' }, h('span', null, 'Person'), h('span', null, 'Role'), h('span', null, 'Status'), h('span')),
        S.users().map((u) => h('div', { class: 'row usr-4' },
          h('span', null, h('strong', null, u.name), h('small', null, '@' + u.username)),
          h('span', null, O.ROLES[u.role]), h('span', null, UI.pill(u.active ? 'Active' : 'Inactive', u.active ? 'ok' : 'mute')),
          h('span', { class: 'r' }, UI.btn('Edit', { kind: 'ghost', onclick: () => openUser(u.id) }))))),
      h('div', { class: 'tab-foot' }, UI.btn('Add user', { icon: 'plus', kind: 'primary', onclick: () => openUser() })));
  }

  function permsTab() {
    const roles = Object.keys(O.ROLES);
    const groups = [...new Set(O.PERMS.map((p) => p.group))];
    return h('div', null,
      h('p', { class: 'note top' }, 'Role mapping is pending owner confirmation. Change these at any time — the Owner column is fixed so you can never lock yourself out.'),
      h('div', { class: 'rows perm' },
        h('div', { class: 'row head perm-4' }, h('span', null, 'Permission'), roles.map((r) => h('span', { class: 'c' }, O.ROLES[r].replace('Business ', '')))),
        groups.map((g) => [h('div', { class: 'row group' }, g),
          O.PERMS.filter((p) => p.group === g).map((p) => h('div', { class: 'row perm-4' }, h('span', null, p.label),
            roles.map((r) => {
              const owner = r === 'owner';
              const cb = h('input', { type: 'checkbox', checked: owner || S.perms()[r].includes(p.key), disabled: owner, 'aria-label': `${O.ROLES[r]}: ${p.label}` });
              cb.addEventListener('change', () => { const x = S.setPerm(r, p.key, cb.checked); if (!x.ok) { UI.toast(x.errors[0], 'bad'); cb.checked = !cb.checked; } else UI.toast('Permission saved'); });
              return h('span', { class: 'c' }, cb);
            })))])));
  }

  function rulesTab() {
    return h('div', null,
      h('p', { class: 'note top' }, 'Stock control is enforced automatically: every undelivered order reserves its linked quantities, and stock is deducted exactly once when fulfillment becomes Delivered. A delivery is rejected if the current balance is insufficient.'),
      h('div', { class: 'panel flat' }, h('h2', null, 'Working status labels'),
        h('p', { class: 'muted' }, 'Awaiting owner review.'),
        Object.entries({ Order: O.STATUS.order, Payment: O.STATUS.payment, Release: O.STATUS.fulfillment }).map(([k, v]) =>
          h('div', { class: 'label-row' }, h('span', null, k), h('div', { class: 'pills' }, v.map((s) => UI.statusPill(s)))))));
  }

  function dataTab() {
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
    file.addEventListener('change', () => {
      const fl = file.files[0]; if (!fl) return;
      const rd = new FileReader();
      rd.onload = () => UI.confirm('Restore backup?', 'This replaces all current data in this browser with the backup file.', () => {
        const r = S.importJSON(String(rd.result));
        if (!r.ok) UI.toast(r.errors[0], 'bad'); else { UI.toast('Backup restored'); refresh(); }
      }, 'Restore', true);
      rd.readAsText(fl); file.value = '';
    });
    const block = (title, text, ...btn) => h('div', { class: 'data-block' }, h('div', null, h('strong', null, title), h('small', null, text)), h('div', null, btn));
    return h('div', null,
      block('Back up data', 'Download everything — items, movements, orders, users — as a JSON file.',
        UI.btn('Download backup', { icon: 'download', onclick() {
          const a = h('a', { href: URL.createObjectURL(new Blob([S.exportJSON()], { type: 'application/json' })), download: `orbit-backup-${UI.today()}.json` });
          document.body.appendChild(a); a.click(); a.remove(); UI.toast('Backup downloaded');
        } })),
      block('Restore from backup', 'Load a file you downloaded earlier.', file, UI.btn('Choose file…', { icon: 'upload', onclick: () => file.click() })),
      block('Reset to sample data', 'Erases everything here and reloads the fictional sample data and demo accounts.',
        UI.btn('Reset…', { kind: 'danger', onclick: () => UI.confirm('Reset all data?', 'All items, movements, orders and users in this browser will be replaced by the sample data. This cannot be undone.', () => {
          S.resetSample().then(() => { location.hash = '#/'; refresh(); });
        }, 'Erase and reset', true) })),
      !S.storageOk() && h('p', { class: 'form-error' }, 'This browser is blocking storage — changes will be lost on reload.'));
  }

  V.admin = function () {
    if (!S.can('users.manage')) return V.denied();
    const tabs = [['users', 'Users'], ['perms', 'Permissions'], ['rules', 'Business rules'], ['security', 'Security & audit'], ['db', 'Database'], ['data', 'Backup']];
    const content = h('div', { class: 'tab-body' });
    const bar = h('nav', { class: 'tabs', role: 'tablist' });
    function show(k) {
      adminTab = k;
      bar.replaceChildren(...tabs.map(([key, label]) => h('button', { type: 'button', role: 'tab', class: key === k ? 'on' : '', 'aria-selected': String(key === k), onclick: () => show(key) }, label)));
      content.replaceChildren({ users: usersTab, perms: permsTab, rules: rulesTab, security: V.securityTab, db: V.databaseTab, data: dataTab }[k]());
    }
    show(adminTab);
    return h('div', { class: 'page' }, UI.pageHead('Admin', 'Who can do what, and the rules the owner has confirmed.'), bar, content);
  };

  V.denied = () => h('div', { class: 'page' }, UI.empty('You do not have access to this page.', 'Ask the owner if you need it — permissions are set in Admin.'));
})();
