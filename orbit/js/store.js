/* ORBIT — data store, business rules, security
 * - The app works on an in-memory copy of the data. Every change is written to the
 *   IndexedDB database (see db.js) in one atomic transaction.
 * - Stock balances are NEVER stored: they are always summed from movements (NFR-06).
 * - Passwords are stored as salted PBKDF2-SHA256 hashes (NFR-01).
 */
(function () {
  const O = window.ORBIT;
  const KEY = 'orbit.v1';         // legacy localStorage copy (migration + fallback)
  const SKEY = 'orbit.session';
  const MAX_FAILS = 5, LOCK_MS = 60 * 1000;
  let S = null;
  let engine = 'indexeddb';        // 'indexeddb' | 'localstorage'
  let storageOk = true, lastError = '';
  let frozen = false, saveTimer = null;

  const nowISO = () => new Date().toISOString();
  const fail = (...errors) => ({ ok: false, errors });
  const ok = (extra) => Object.assign({ ok: true, errors: [] }, extra);
  const nextId = (kind, prefix) => prefix + ++S.counters[kind];

  /* ====================================================================
   * Password hashing
   * ==================================================================== */
  const enc = new TextEncoder();
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const hasSubtle = () => !!(window.crypto && crypto.subtle);

  async function derive(pw, saltB64, iter, algo) {
    if (algo === 'fallback') return O.hash(saltB64 + '|' + pw);
    const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(saltB64), iterations: iter }, key, 256);
    return b64(bits);
  }
  async function makePw(pw) {
    const salt = new Uint8Array(16);
    if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(salt);
    else for (let i = 0; i < 16; i++) salt[i] = Math.floor(Math.random() * 256);
    const saltB64 = b64(salt);
    if (hasSubtle()) {
      const iter = 120000;
      return { algo: 'pbkdf2-sha256', iter, salt: saltB64, hash: await derive(pw, saltB64, iter, 'pbkdf2-sha256') };
    }
    // Insecure contexts (plain http on a LAN address) have no Web Crypto: weaker fallback.
    return { algo: 'fallback', iter: 1, salt: saltB64, hash: await derive(pw, saltB64, 1, 'fallback') };
  }
  async function verifyPw(u, pw) {
    if (typeof u.pw === 'string') return u.pw === O.pwHash(u.username, pw);   // legacy hash from an older backup
    if (!u.pw) return false;
    return (await derive(pw, u.pw.salt, u.pw.iter, u.pw.algo)) === u.pw.hash;
  }
  async function hashSeedUsers(d) {
    for (const u of d.users) if (u._seedPw) { u.pw = await makePw(u._seedPw); delete u._seedPw; }
  }

  /* ====================================================================
   * Tables <-> in-memory model
   * ==================================================================== */
  const natural = (a, b) => String(a.id).localeCompare(String(b.id), undefined, { numeric: true });

  function toTables(s) {
    const run = {}, notes = [];
    s.movements.slice().sort((a, b) => new Date(a.at) - new Date(b.at) || natural(a, b)).forEach((m) => {
      run[m.itemId] = (run[m.itemId] || 0) + m.delta;
      if (m.type === 'adjustment' || m.type === 'cutting') {
        notes.push({ id: 'an_' + m.id, movementId: m.id, itemId: m.itemId, reason: m.note, resultingQty: run[m.itemId], at: m.at, userId: m.userId });
      }
    });
    const orders = [], lines = [], hist = [];
    s.orders.forEach((o) => {
      const { items, history, ...head } = o;
      orders.push(head);
      items.forEach((li, i) => lines.push({ ...li, orderId: o.id, line: i + 1 }));
      history.forEach((e, i) => hist.push({ id: `${o.id}_h${i + 1}`, orderId: o.id, seq: i + 1, ...e }));
    });
    return {
      users: s.users, items: s.items, movements: s.movements, adjustment_notes: notes,
      roles: Object.keys(s.perms).map((r) => ({ role: r, name: O.ROLES[r] || r, permissions: s.perms[r] })),
      orders, order_items: lines, status_history: hist,
      settings: [
        { key: 'rules', value: s.rules }, { key: 'counters', value: s.counters },
        { key: 'security', value: s.security }, { key: 'meta', value: { version: 1 } },
      ],
      audit_log: s.audit, test_results: s.tests,
    };
  }

  function fromTables(T) {
    const group = (rows) => { const m = new Map(); (rows || []).forEach((r) => { if (!m.has(r.orderId)) m.set(r.orderId, []); m.get(r.orderId).push(r); }); return m; };
    const lines = group(T.order_items), hist = group(T.status_history);
    const set = (k) => ((T.settings || []).find((x) => x.key === k) || {}).value;
    const perms = {};
    (T.roles || []).forEach((r) => { perms[r.role] = r.permissions; });
    return {
      version: 1,
      users: (T.users || []).sort(natural), items: (T.items || []).sort(natural), movements: (T.movements || []).sort(natural),
      orders: (T.orders || []).sort(natural).map((o) => ({
        ...o,
        items: (lines.get(o.id) || []).sort((a, b) => a.line - b.line).map(({ orderId, line, ...li }) => li),
        history: (hist.get(o.id) || []).sort((a, b) => a.seq - b.seq).map(({ id, orderId, seq, ...e }) => e),
      })),
      perms, rules: set('rules'), counters: set('counters'), security: set('security'),
      audit: (T.audit_log || []).sort(natural), tests: (T.test_results || []).sort(natural),
    };
  }

  function defaults(d) {
    d.audit = d.audit || []; d.tests = d.tests || []; d.orders = d.orders || [];
    // Legacy records already marked Delivered predate automatic deductions. Treat their
    // balances as previously reconciled so upgrades never deduct historical orders twice.
    d.orders.forEach((order) => { if (order.fulfillment === 'Delivered') order.deducted = true; });
    d.security = d.security || { lock: {} }; d.security.lock = d.security.lock || {};
    d.counters = d.counters || {};
    ['item', 'movement', 'order', 'user', 'line', 'audit', 'test'].forEach((k) => { if (typeof d.counters[k] !== 'number') d.counters[k] = 0; });
    d.rules = Object.assign({}, d.rules || {});
    // Stock reservation and delivery deduction are mandatory system rules, not owner toggles.
    d.rules.reserveOpenOrders = true;
    delete d.rules.deductOnRelease; // retired legacy option; delivery now has one fixed rule.
    d.perms = d.perms || JSON.parse(JSON.stringify(O.DEFAULT_PERMS));
    return d;
  }

  /* ====================================================================
   * Persistence
   * ==================================================================== */
  async function persistNow() {
    if (frozen || !S) return;
    try {
      if (engine === 'indexeddb') await O.db.saveAll(toTables(S));
      else localStorage.setItem(KEY, JSON.stringify(S));
      storageOk = true;
    } catch (e) { storageOk = false; lastError = String((e && e.message) || e); }
  }
  function save() {
    if (frozen) return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistNow, 0);
  }
  const flush = () => { clearTimeout(saveTimer); return persistNow(); };
  window.addEventListener('pagehide', () => { if (S) persistNow(); });

  async function init() {
    let loaded = null;
    try {
      await O.db.open();
      const T = await O.db.loadAll();
      if (T.users.length) loaded = fromTables(T);
    } catch (e) { engine = 'localstorage'; lastError = String((e && e.message) || e); }
    if (!loaded) {                                  // first run, or data from the earlier localStorage version
      let raw = null;
      try { raw = localStorage.getItem(KEY); } catch (e) { /* ignore */ }
      if (raw) { try { const d = JSON.parse(raw); if (d && Array.isArray(d.items) && Array.isArray(d.users)) loaded = d; } catch (e) { /* ignore */ } }
    }
    if (!loaded) loaded = O.seed();
    await hashSeedUsers(loaded);
    S = defaults(loaded);
    await persistNow();
  }

  /* ====================================================================
   * Audit trail
   * ==================================================================== */
  function audit(action, detail, who, usernameHint) {
    const u = who === undefined ? currentUser() : who;
    S.audit.push({ id: nextId('audit', 'a'), at: nowISO(), userId: u ? u.id : null, username: u ? u.username : (usernameHint || ''), action, detail: detail || '' });
    if (S.audit.length > 2000) S.audit.splice(0, S.audit.length - 2000);
  }

  /* ====================================================================
   * Session, login, permissions
   * ==================================================================== */
  function currentUser() {
    if (!S) return null;
    let id = null;
    try { id = sessionStorage.getItem(SKEY); } catch (e) { /* ignore */ }
    return S.users.find((x) => x.id === id && x.active) || null;
  }
  function can(perm) {
    const u = currentUser();
    if (!u) return false;
    if (u.role === 'owner') return true;               // the owner can never be locked out
    return (S.perms[u.role] || []).includes(perm);
  }

  async function login(username, password) {
    const un = String(username || '').trim().toLowerCase();
    const lock = S.security.lock[un] || { count: 0, until: 0 };
    if (lock.until > Date.now()) {
      audit('login.blocked', 'Attempt while locked', null, un);
      save();
      return fail(`Too many failed attempts. Try again in ${Math.ceil((lock.until - Date.now()) / 1000)} seconds.`);
    }
    const u = S.users.find((x) => x.username.toLowerCase() === un);
    const good = u ? await verifyPw(u, String(password || '')) : false;
    if (!good) {
      lock.count += 1;
      let msg = 'Incorrect username or password.';
      if (lock.count >= MAX_FAILS) {
        lock.until = Date.now() + LOCK_MS; lock.count = 0;
        audit('login.locked', `Locked for ${LOCK_MS / 1000}s after ${MAX_FAILS} failed attempts`, null, un);
        msg = `Too many failed attempts. This username is locked for ${LOCK_MS / 1000} seconds.`;
      } else {
        audit('login.fail', 'Wrong username or password', null, un);
      }
      S.security.lock[un] = lock;
      save();
      return fail(msg);
    }
    if (!u.active) { audit('login.fail', 'Inactive account', null, un); save(); return fail('This account is inactive. Ask the owner to reactivate it.'); }
    delete S.security.lock[un];
    if (typeof u.pw === 'string') u.pw = await makePw(password);   // upgrade an old-style hash
    try { sessionStorage.setItem(SKEY, u.id); } catch (e) { /* ignore */ }
    audit('login.success', '', u);
    save();
    return ok({ user: u });
  }
  function logout(reason) {
    const u = currentUser();
    if (u) { audit(reason === 'timeout' ? 'session.timeout' : 'logout', '', u); save(); }
    try { sessionStorage.removeItem(SKEY); } catch (e) { /* ignore */ }
  }
  const userName = (id) => (S.users.find((u) => u.id === id) || { name: 'Unknown' }).name;

  /* ====================================================================
   * Derived quantities
   * ==================================================================== */
  function committedMap() {
    const map = {};
    S.orders.forEach((o) => {
      if (o.status === 'Cancelled' || o.deducted) return;
      o.items.forEach((li) => { if (li.itemId) map[li.itemId] = (map[li.itemId] || 0) + li.qty; });
    });
    return map;
  }
  function balances() {
    const on = {};
    S.movements.forEach((mv) => { on[mv.itemId] = (on[mv.itemId] || 0) + mv.delta; });
    // Undelivered, non-cancelled orders always reserve stock to prevent overselling.
    const com = committedMap();
    const out = {};
    S.items.forEach((it) => {
      const onHand = on[it.id] || 0, committed = com[it.id] || 0;
      out[it.id] = { onHand, committed, available: onHand - committed };
    });
    return out;
  }
  const balanceOf = (id) => balances()[id] || { onHand: 0, committed: 0, available: 0 };

  /* ====================================================================
   * Lumber items
   * ==================================================================== */
  const dimText = (it) => `${it.thickness}″ × ${it.width}″ × ${it.length}′`;
  const dimKey = (it) => `${it.thickness}x${it.width}x${it.length}`;
  const num = (v) => (v === '' || v == null ? NaN : Number(v));

  function saveItem(data, id) {
    if (!can('item.manage')) return fail('You do not have permission to manage lumber items.');
    const errors = [];
    const t = num(data.thickness), w = num(data.width), l = num(data.length);
    const price = data.price === '' || data.price == null ? null : num(data.price);
    const bf = data.bf === '' || data.bf == null ? null : num(data.bf);
    const woodType = String(data.woodType || '').trim();
    if (!woodType) errors.push('Wood type is required.');
    [['Thickness', t], ['Width', w], ['Length', l]].forEach(([n, v]) => { if (!Number.isFinite(v) || !(v > 0)) errors.push(`${n} must be a number greater than zero.`); });
    if (price !== null && (!Number.isFinite(price) || !(price >= 0))) errors.push('Price must be a valid number and cannot be negative.');
    if (bf !== null && (!Number.isFinite(bf) || !(bf >= 0))) errors.push('Board-foot value must be a number, zero or more.');
    if (!errors.length) {
      const dup = S.items.find((x) => x.id !== id && x.woodType.toLowerCase() === woodType.toLowerCase() && x.thickness === t && x.width === w && x.length === l);
      if (dup) errors.push(`An item for ${woodType} ${t}×${w}×${l} already exists (“${dup.description}”).`);
    }
    if (errors.length) return { ok: false, errors };
    const description = String(data.description || '').trim() || `${woodType} lumber ${t}×${w}×${l}`;
    const fields = { description, woodType, thickness: t, width: w, length: l, unit: data.unit || 'pcs', price, bf };
    if (id) {
      const it = S.items.find((x) => x.id === id);
      if (!it) return fail('Item not found.');
      Object.assign(it, fields, { active: data.active !== false });
      audit('item.update', description); save();
      return ok({ item: it });
    }
    const it = Object.assign({ id: nextId('item', 'i'), active: true, createdAt: nowISO() }, fields);
    S.items.push(it);
    audit('item.create', description); save();
    return ok({ item: it });
  }

  /* ====================================================================
   * Stock movements
   * ==================================================================== */
  function addMovement({ itemId, type, delta, note, at }) {
    const perm = type === 'incoming' ? 'stock.receive' : 'stock.adjust';
    if (!can(perm)) return fail('You do not have permission to record this stock movement.');
    const item = S.items.find((x) => x.id === itemId);
    const errors = [];
    if (!item) errors.push('Select a lumber item.');
    if (!['incoming', 'adjustment', 'cutting'].includes(type)) errors.push('Choose a valid stock movement type.');
    const d = Number(delta);
    if (!Number.isInteger(d) || d === 0) errors.push('Quantity must be a whole number greater than zero.');
    if ((type === 'adjustment' || type === 'cutting') && !String(note || '').trim()) errors.push('A note explaining the adjustment is required.');
    if (type === 'incoming' && d < 0) errors.push('Incoming quantity must be positive.');
    if (item && !errors.length && d < 0) {
      const bal = balanceOf(itemId).onHand;
      if (bal + d < 0) errors.push(`Cannot remove ${-d}: only ${bal} recorded for this item.`);
    }
    if (errors.length) return { ok: false, errors };
    const mv = { id: nextId('movement', 'm'), itemId, type, delta: d, note: String(note || '').trim(), userId: currentUser().id, at: at ? new Date(at).toISOString() : nowISO() };
    S.movements.push(mv);
    audit('stock.' + type, `${d > 0 ? '+' : ''}${d} · ${dimText(item)}`);
    save();
    return ok({ movement: mv, balance: balanceOf(itemId).onHand });
  }

  /* ====================================================================
   * Orders
   * ==================================================================== */
  function createOrder(data) {
    if (!can('order.create')) return fail('You do not have permission to create orders.');
    const errors = [];
    if (!String(data.customer || '').trim()) errors.push('Customer name is required.');
    if (!data.date || Number.isNaN(Date.parse(data.date))) errors.push('A valid order date is required.');
    if (!['Pickup', 'Delivery'].includes(data.mode)) errors.push('Choose Pickup or Delivery.');
    if (data.mode === 'Delivery' && !String(data.address || '').trim()) errors.push('Delivery address is required for delivery orders.');
    if (!data.lines || !data.lines.length) errors.push('Add at least one lumber line.');
    const items = [];
    (data.lines || []).forEach((ln, i) => {
      const n = i + 1, qty = Number(ln.qty);
      if (!Number.isInteger(qty) || qty <= 0) errors.push(`Line ${n}: quantity must be a whole number greater than zero.`);
      const it = ln.itemId ? S.items.find((x) => x.id === ln.itemId) : null;
      if (ln.itemId && !it) errors.push(`Line ${n}: the selected item no longer exists.`);
      if (it && !it.active) errors.push(`Line ${n}: this item is inactive and cannot be ordered.`);
      if (!ln.itemId && !String(ln.desc || '').trim()) errors.push(`Line ${n}: choose an item or describe the custom lumber.`);
      const price = ln.price === '' || ln.price == null ? null : Number(ln.price);
      if (price !== null && (!Number.isFinite(price) || !(price >= 0))) errors.push(`Line ${n}: price must be a valid number and cannot be negative.`);
      items.push({ id: '', itemId: it ? it.id : null, desc: it ? `${it.woodType} lumber` : String(ln.desc || '').trim(), dims: it ? dimText(it) : String(ln.dims || '').trim(), qty, price });
    });
    // Check the whole order by item (including repeated lines) before saving anything.
    // Existing undelivered orders are treated as commitments to prevent overselling.
    const requestedByItem = new Map();
    items.forEach((li) => {
      if (li.itemId) requestedByItem.set(li.itemId, (requestedByItem.get(li.itemId) || 0) + li.qty);
    });
    requestedByItem.forEach((requested, itemId) => {
      const item = S.items.find((x) => x.id === itemId);
      const onHand = balanceOf(itemId).onHand;
      const alreadyCommitted = committedMap()[itemId] || 0;
      const available = onHand - alreadyCommitted;
      if (requested > available) {
        errors.push(`${item ? item.description : 'Selected item'}: requested ${requested}, but only ${Math.max(0, available)} is available.`);
      }
    });
    if (errors.length) return { ok: false, errors };
    items.forEach((li) => { li.id = nextId('line', 'oi'); });
    const seq = ++S.counters.order;
    const year = new Date(data.date).getFullYear() || new Date().getFullYear();
    const at = nowISO(), uid = currentUser().id;
    const payment = O.STATUS.payment.includes(data.payment) ? data.payment : 'Unpaid';
    const order = {
      id: 'o' + seq, ref: `ORD-${year}-${String(seq).padStart(4, '0')}`,
      customer: String(data.customer).trim(), date: data.date, mode: data.mode,
      address: data.mode === 'Delivery' ? String(data.address).trim() : '', note: String(data.note || '').trim(),
      items, status: 'Confirmed', payment, fulfillment: 'Pending', deducted: false, createdBy: uid, createdAt: at,
      history: [{ at, by: uid, field: 'created', from: '', to: 'Confirmed', note: 'Order recorded' }],
    };
    if (payment !== 'Unpaid') order.history.push({ at, by: uid, field: 'payment', from: 'Unpaid', to: payment, note: 'Set when the order was recorded' });
    S.orders.push(order);
    audit('order.create', order.ref); save();
    return ok({ order });
  }

  function updateOrderStatus(orderId, changes, note) {
    if (!can('order.status')) return fail('You do not have permission to update order status.');
    const o = S.orders.find((x) => x.id === orderId);
    if (!o) return fail('Order not found.');
    const map = { status: 'order', payment: 'payment', fulfillment: 'fulfillment' };
    const errors = [];
    Object.keys(changes).forEach((f) => {
      if (!map[f] || !O.STATUS[map[f]].includes(changes[f])) errors.push(`“${changes[f]}” is not an approved ${f} status.`);
    });
    if (errors.length) return { ok: false, errors };

    if ((o.status === 'Cancelled' || changes.status === 'Cancelled') && changes.fulfillment === 'Delivered') {
      return fail('A cancelled order cannot be marked as delivered.');
    }
    if (o.fulfillment === 'Delivered' && changes.status === 'Cancelled') {
      return fail('A delivered order cannot be cancelled after its stock has been deducted.');
    }

    // Delivery is the stock-commit point. Validate every linked item before changing
    // status or writing movements, so a shortage never leaves a partially updated order.
    const deliveringNow = changes.fulfillment === 'Delivered' && o.fulfillment !== 'Delivered' && !o.deducted;
    const deductions = new Map();
    if (deliveringNow) {
      o.items.forEach((li) => {
        if (li.itemId) deductions.set(li.itemId, (deductions.get(li.itemId) || 0) + li.qty);
      });
      deductions.forEach((requested, itemId) => {
        const item = S.items.find((x) => x.id === itemId);
        const available = balanceOf(itemId).onHand;
        if (requested > available) errors.push(`${item ? item.description : 'Selected item'}: cannot mark delivered. ${requested} required, ${available} currently in stock.`);
      });
      if (errors.length) return { ok: false, errors };
    }

    const at = nowISO(), uid = currentUser().id;
    let changed = 0;
    Object.keys(changes).forEach((f) => {
      if (o[f] === changes[f]) return;
      o.history.push({ at, by: uid, field: f, from: o[f], to: changes[f], note: String(note || '').trim() });
      audit('order.status', `${o.ref} ${f}: ${o[f]} → ${changes[f]}`);
      o[f] = changes[f];
      changed++;
    });
    if (!changed) return fail('Nothing changed — pick a different status.');

    // Deduct exactly once, only when the order reaches Delivered.
    if (deliveringNow) {
      deductions.forEach((qty, itemId) => {
        S.movements.push({ id: nextId('movement', 'm'), itemId, type: 'release', delta: -qty,
          note: `Delivered for ${o.ref}`, userId: uid, at });
      });
      o.deducted = true;
      audit('stock.order-delivered', `${o.ref}: stock deducted once`);
    }
    save();
    return ok({ order: o, warnings: [] });
  }

  /* ====================================================================
   * Users, permissions, rules
   * ==================================================================== */
  async function addUser({ name, username, password, role }) {
    if (!can('users.manage')) return fail('Only the owner can manage users.');
    const errors = [];
    const un = String(username || '').trim().toLowerCase();
    if (!String(name || '').trim()) errors.push('Name is required.');
    if (!/^[a-z0-9._-]{3,}$/.test(un)) errors.push('Username needs at least 3 letters, numbers, dots, dashes or underscores.');
    if (S.users.some((u) => u.username.toLowerCase() === un)) errors.push('That username is already taken.');
    if (String(password || '').length < 6) errors.push('Password must be at least 6 characters.');
    if (!O.ROLES[role]) errors.push('Choose a role.');
    if (errors.length) return { ok: false, errors };
    const pw = await makePw(password);
    S.users.push({ id: nextId('user', 'u'), name: String(name).trim(), username: un, role, active: true, pw });
    audit('user.add', `${un} as ${O.ROLES[role]}`); save();
    return ok();
  }
  async function updateUser(id, { name, role, active, password }) {
    if (!can('users.manage')) return fail('Only the owner can manage users.');
    const u = S.users.find((x) => x.id === id);
    if (!u) return fail('User not found.');
    const me = currentUser();
    const errors = [];
    if (!String(name || '').trim()) errors.push('Name is required.');
    if (id === me.id && (role !== u.role || active === false)) errors.push('You cannot change your own role or deactivate yourself.');
    if (password && String(password).length < 6) errors.push('New password must be at least 6 characters.');
    if (errors.length) return { ok: false, errors };
    const parts = [];
    if (role !== u.role) parts.push(`role ${u.role} → ${role}`);
    if ((active !== false) !== u.active) parts.push(active !== false ? 'activated' : 'deactivated');
    if (password) { u.pw = await makePw(password); parts.push('password reset'); }
    u.name = String(name).trim(); u.role = role; u.active = active !== false;
    audit('user.update', `${u.username}${parts.length ? ': ' + parts.join(', ') : ''}`); save();
    return ok();
  }
  function setPerm(role, perm, on) {
    if (!can('users.manage')) return fail('Only the owner can change permissions.');
    if (role === 'owner') return fail('Owner permissions cannot be reduced.');
    const list = S.perms[role] || (S.perms[role] = []);
    const i = list.indexOf(perm);
    if (on && i < 0) list.push(perm);
    if (!on && i >= 0) list.splice(i, 1);
    audit('perm.change', `${role}: ${perm} ${on ? 'granted' : 'revoked'}`); save();
    return ok();
  }
  function setRule(key, value) {
    if (!can('users.manage')) return fail('Only the owner can change business rules.');
    S.rules[key] = !!value;
    audit('rule.change', `${key} ${value ? 'on' : 'off'}`); save();
    return ok();
  }

  /* ====================================================================
   * Backup / reset
   * ==================================================================== */
  const exportJSON = () => JSON.stringify(S, null, 2);
  function importJSON(text) {
    if (!can('users.manage')) return fail('Only the owner can restore a backup.');
    let data;
    try { data = JSON.parse(text); } catch (e) { return fail('That file is not valid JSON.'); }
    const need = ['users', 'items', 'movements', 'orders', 'perms', 'rules', 'counters'];
    if (!data || need.some((k) => !(k in data))) return fail('That file is not an ORBIT backup.');
    if (!data.users.some((u) => u.role === 'owner' && u.active)) return fail('Backup has no active owner account.');
    S = defaults(data);
    audit('data.restore', 'Backup restored', null, 'system'); save();
    return ok();
  }
  async function resetSample() {
    if (!can('users.manage')) return fail('Only the owner can reset data.');
    const d = O.seed();
    await hashSeedUsers(d);
    S = defaults(d);
    try { sessionStorage.removeItem(SKEY); } catch (e) { /* ignore */ }
    audit('data.reset', 'Sample data reloaded', null, 'system');
    await flush();
    return ok();
  }

  /* ====================================================================
   * Integrity check (SRS §6.3) — evidence for NFR-05 / NFR-06
   * ==================================================================== */
  function integrity() {
    const itemIds = new Set(S.items.map((i) => i.id)), userIds = new Set(S.users.map((u) => u.id));
    const bad = (arr) => (arr.length ? `${arr.length} problem${arr.length === 1 ? '' : 's'}: ${arr.slice(0, 3).join(', ')}` : '');
    const checks = [];
    const add = (name, problems, okText) => checks.push({ name, ok: !problems.length, detail: problems.length ? bad(problems) : okText });
    add('Every movement points to an existing item', S.movements.filter((m) => !itemIds.has(m.itemId)).map((m) => m.id), `${S.movements.length} movements checked`);
    add('Every movement records a responsible user', S.movements.filter((m) => !userIds.has(m.userId)).map((m) => m.id), 'User and time present on all movements');
    add('Every movement is a non-zero whole number', S.movements.filter((m) => !Number.isInteger(m.delta) || m.delta === 0).map((m) => m.id), 'Quantities valid');
    add('Adjustments and cutting changes all carry a note', S.movements.filter((m) => (m.type === 'adjustment' || m.type === 'cutting') && !String(m.note || '').trim()).map((m) => m.id), 'Notes present');
    add('No item stores a quantity (balances come only from movements)', S.items.filter((i) => ['qty', 'quantity', 'onHand', 'balance', 'stock'].some((k) => k in i)).map((i) => i.id), 'No quantity field on any item');
    add('No recorded balance is negative', S.items.filter((i) => balanceOf(i.id).onHand < 0).map((i) => dimText(i)), 'All balances zero or more');
    const refs = S.orders.map((o) => o.ref);
    add('Order references are unique', refs.filter((r, i) => refs.indexOf(r) !== i), `${refs.length} references checked`);
    add('Every order line has a positive whole quantity and a valid item link', S.orders.flatMap((o) => o.items.filter((li) => !Number.isInteger(li.qty) || li.qty <= 0 || (li.itemId && !itemIds.has(li.itemId))).map(() => o.ref)), 'Order lines valid');
    add('Order, payment and release statuses use approved values', S.orders.filter((o) => !O.STATUS.order.includes(o.status) || !O.STATUS.payment.includes(o.payment) || !O.STATUS.fulfillment.includes(o.fulfillment)).map((o) => o.ref), 'Only approved labels in use');
    add('Every status-history entry has a user and time', S.orders.flatMap((o) => o.history.filter((e) => !e.at || !userIds.has(e.by)).map(() => o.ref)), 'History complete');
    add('Every user has a role that exists', S.users.filter((u) => !S.perms[u.role]).map((u) => u.username), 'Roles valid');
    return checks;
  }

  /* ====================================================================
   * Test evidence (SRS §9 test cases)
   * ==================================================================== */
  function browserName() {
    const ua = navigator.userAgent;
    const m = (re, n) => { const x = ua.match(re); return x ? `${n} ${x[1].split('.')[0]}` : null; };
    return m(/Edg\/([\d.]+)/, 'Edge') || m(/OPR\/([\d.]+)/, 'Opera') || m(/Firefox\/([\d.]+)/, 'Firefox') ||
      m(/Chrome\/([\d.]+)/, 'Chrome') || m(/Version\/([\d.]+).*Safari/, 'Safari') || 'Unknown browser';
  }
  function recordTest(tcId, result, note) {
    const u = currentUser();
    if (!u) return fail('Sign in to record a test result.');
    if (!O.TESTS.some((t) => t.id === tcId)) return fail('Unknown test case.');
    if (!['Pass', 'Fail', 'Not run'].includes(result)) return fail('Choose Pass, Fail or Not run.');
    if (result === 'Fail' && !String(note || '').trim()) return fail('Describe what failed so it can be fixed.');
    S.tests.push({ id: nextId('test', 't'), tcId, result, tester: u.name, userId: u.id, at: nowISO(), note: String(note || '').trim(), browser: browserName() });
    audit('test.record', `${tcId}: ${result}`); save();
    return ok();
  }
  function latestTests() {
    const map = {};
    S.tests.forEach((t) => { map[t.tcId] = t; });
    return map;
  }

  /* Temporarily load synthetic records (never saved) so NFR-04 can be measured. */
  function withSynthetic(n, fn) {
    const keep = { items: S.items, movements: S.movements, orders: S.orders };
    frozen = true;
    try {
      const items = keep.items.slice(), mv = keep.movements.slice(), od = keep.orders.slice();
      for (let i = 0; i < 100; i++) items.push({ id: 'x' + i, description: 'Synthetic ' + i, woodType: 'Test wood ' + 'ABCDE'[i % 5], thickness: 1 + (i % 4), width: 2 + (i % 6), length: 6 + (i % 4) * 2, unit: 'pcs', price: 50 + i, bf: (i % 9) + 1, active: true, createdAt: nowISO() });
      for (let i = 0; i < n; i++) {
        const it = items[i % items.length], at = new Date(Date.now() - i * 60000).toISOString();
        mv.push({ id: 'xm' + i, itemId: it.id, type: 'incoming', delta: 1 + (i % 20), note: 'synthetic', userId: 'u1', at });
        od.push({ id: 'xo' + i, ref: 'TEST-' + i, customer: 'Synthetic customer ' + i, date: '2026-01-01', mode: 'Pickup', address: '', note: '', items: [{ id: 'xl' + i, itemId: it.id, desc: 'Test lumber', dims: dimText(it), qty: 1 + (i % 9), price: it.price }], status: O.STATUS.order[i % 5], payment: O.STATUS.payment[i % 3], fulfillment: 'Pending', deducted: false, createdBy: 'u1', createdAt: at, history: [] });
      }
      S.items = items; S.movements = mv; S.orders = od;
      return fn();
    } finally { S.items = keep.items; S.movements = keep.movements; S.orders = keep.orders; frozen = false; }
  }

  O.store = {
    init, flush, get: () => S,
    engine: () => engine, storageOk: () => storageOk, lastError: () => lastError,
    policy: { MAX_FAILS, LOCK_MS, IDLE_MS: 15 * 60 * 1000, hashing: () => (hasSubtle() ? 'PBKDF2-SHA256 · 120,000 rounds · random salt' : 'Fallback hash (Web Crypto unavailable on this address)') },
    currentUser, can, login, logout, userName,
    users: () => S.users, items: () => S.items, movements: () => S.movements, orders: () => S.orders,
    perms: () => S.perms, rules: () => S.rules, audit: () => S.audit, tests: () => S.tests,
    balances, balanceOf, dimText, dimKey,
    saveItem, addMovement, createOrder, updateOrderStatus,
    addUser, updateUser, setPerm, setRule,
    exportJSON, importJSON, resetSample,
    integrity, recordTest, latestTests, browserName, withSynthetic,
  };
})();
