/* ORBIT — constants and sample data
 * Everything lives on one global namespace (window.ORBIT) so the app runs by
 * simply opening index.html — no build step, no server, no Python.
 */
(function () {
  const O = (window.ORBIT = window.ORBIT || {});

  /* ---------- tiny non-cryptographic hash (prototype only) ---------- */
  O.hash = function (str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  };
  O.pwHash = (username, pw) => O.hash('orbit|' + String(username).toLowerCase() + '|' + pw);

  /* ---------- permissions & roles (SRS FR-016, NFR-02) ---------- */
  O.PERMS = [
    { key: 'inventory.view', label: 'View inventory & stock history', group: 'Inventory' },
    { key: 'item.manage', label: 'Create & edit lumber items', group: 'Inventory' },
    { key: 'stock.receive', label: 'Record incoming stock', group: 'Inventory' },
    { key: 'stock.adjust', label: 'Record stock adjustments', group: 'Inventory' },
    { key: 'orders.view', label: 'View orders', group: 'Orders' },
    { key: 'order.create', label: 'Create confirmed orders', group: 'Orders' },
    { key: 'order.status', label: 'Update order, payment & release status', group: 'Orders' },
    { key: 'summary.view', label: 'View summaries', group: 'Overview' },
    { key: 'users.manage', label: 'Manage users, permissions & rules', group: 'Administration' },
  ];
  O.ROLES = { owner: 'Business Owner', cashier: 'Cashier', stock: 'Stock Staff' };
  // Starting point only — SRS says the owner must confirm the real mapping.
  O.DEFAULT_PERMS = {
    owner: O.PERMS.map((p) => p.key),
    cashier: ['inventory.view', 'orders.view', 'order.create', 'order.status', 'summary.view'],
    stock: ['inventory.view', 'stock.receive', 'stock.adjust'],
  };

  /* ---------- status vocabularies (labels still need owner review) ---------- */
  O.STATUS = {
    order: ['Confirmed', 'In preparation', 'Ready', 'Completed', 'Cancelled'],
    payment: ['Unpaid', 'Partially paid', 'Paid'],
    fulfillment: ['Pending', 'Released', 'Delivered'],
  };
  O.STATUS_TONE = {
    Confirmed: 'info', 'In preparation': 'warn', Ready: 'accent', Completed: 'ok', Cancelled: 'mute',
    Unpaid: 'bad', 'Partially paid': 'warn', Paid: 'ok',
    Pending: 'mute', Released: 'info', Delivered: 'ok',
  };
  O.MOVE = {
    opening: 'Opening balance',
    incoming: 'Incoming',
    adjustment: 'Adjustment',
    cutting: 'Cutting adjustment',
    release: 'Release',
  };
  O.WOOD_SUGGESTIONS = ['Coconut'];

  /* ---------- requirement register shown on the Project page (SRS §3, §9) ---------- */
  O.REQS = [
    ['FR-001', 'Create, view and edit lumber item records', 'M', 'Proposed', 'Inventory · Item form', '#/inventory'],
    ['FR-002', 'Record incoming lumber quantity', 'M', 'Proposed', 'Receive stock', '#/movements'],
    ['FR-003', 'Display recorded on-hand and available quantities', 'M', 'Pending stock-rule confirmation', 'Inventory · Business rules', '#/inventory'],
    ['FR-004', 'Enter and view board-foot values (no auto-calculation)', 'M', 'Proposed · scope limited', 'Item form / detail', '#/inventory'],
    ['FR-005', 'Record each stock movement with item, type, quantity, time, user', 'M', 'Proposed', 'Movements', '#/movements'],
    ['FR-006', 'Record cutting-related adjustment with note', 'S', 'Pending workflow confirmation', 'Adjust stock', '#/movements'],
    ['FR-007', 'Create confirmed customer order', 'M', 'Proposed', 'New order', '#/orders/new'],
    ['FR-008', 'Assign unique order reference', 'M', 'Proposed', 'Orders', '#/orders'],
    ['FR-009', 'View orders and update order status', 'M', 'Status labels to confirm', 'Order detail', '#/orders'],
    ['FR-010', 'Record payment status (no payment processing)', 'M', 'Proposed', 'Order detail', '#/orders'],
    ['FR-011', 'Record released / delivered', 'M', 'Pending stock-deduction rule', 'Order detail', '#/orders'],
    ['FR-012', 'Search / filter inventory by wood type and dimensions', 'M', 'Proposed', 'Inventory filters', '#/inventory'],
    ['FR-013', 'Search / filter orders by reference, customer, status', 'S', 'Proposed', 'Order filters', '#/orders'],
    ['FR-014', 'Basic inventory and order summaries', 'S', 'Proposed', 'Overview', '#/'],
    ['FR-015', 'Stock movement history with responsible user', 'S', 'Proposed', 'Movements', '#/movements'],
    ['FR-016', 'Authentication and owner-assigned permissions', 'M', 'Pending role confirmation', 'Login · Admin', '#/admin'],
  ];
  O.PENDING = [
    ['Stock reservation & deduction', 'Until the owner confirms the triggering event, ORBIT records movements and shows recorded balances without reserving or deducting automatically.', 'Admin → Business rules (both switches off by default)'],
    ['Cutting process', 'Cutting output, leftovers and scrap are entered as authorized manual adjustments with a note.', 'Movements → Adjust stock → Cutting adjustment'],
    ['Board-foot values', 'Stored exactly as entered. No formula, rounding or per-piece / per-batch convention is applied.', 'Item form → Board-foot value (as entered)'],
    ['Status labels', 'Order, payment and release labels are a working set awaiting owner review.', 'Order detail → Update status'],
    ['User permissions', 'Owner decides who may create, receive, adjust and update. The matrix is configurable, not fixed.', 'Admin → Permissions'],
    ['Physical reconciliation', 'Quantities are recorded balances, not a guarantee of physical stock. Adjustments keep a trail.', 'Every quantity is labelled “recorded”'],
  ];
  O.INCREMENTS = [
    ['1', 'Foundation & catalogue', 'Authentication, owner-approved access, lumber item records.'],
    ['2', 'Stock recording', 'Incoming stock, movement history, manual board-foot, adjustment notes.'],
    ['3', 'Customer orders', 'Confirmed orders, unique references, search, payment and release status.'],
    ['4', 'Summaries & checks', 'Overview, role and validation checks, browser testing.'],
  ];
  O.TEAM = [
    ['Ahmieza Beau Bravo', 'Project Lead / System Analyst'],
    ['Jeshiel Mae G. Azote', 'Interviewer / Front-End / UI-UX'],
    ['Kurt Ashly Sevillana', 'Back-End / Database Manager'],
    ['Jessa Mae Sumaylo', 'Documentation / Quality Assurance'],
  ];

  /* ---------- sample data (clearly fictional; reset any time in Admin) ---------- */
  O.seed = function () {
    const now = Date.now(), DAY = 864e5;
    const iso = (daysAgo, hour) => {
      const d = new Date(now - daysAgo * DAY);
      if (hour != null) d.setHours(hour, 0, 0, 0);
      return d.toISOString();
    };
    const users = [
      { id: 'u1', name: 'Junrey Guijapon', username: 'owner', role: 'owner', active: true, pw: null, _seedPw: 'owner123' },
      { id: 'u2', name: 'Sample Cashier', username: 'cashier', role: 'cashier', active: true, pw: null, _seedPw: 'cashier123' },
      { id: 'u3', name: 'Sample Stock Staff', username: 'stock', role: 'stock', active: true, pw: null, _seedPw: 'stock123' },
    ];
    // [thickness in, width in, length ft, price, board-foot as entered, recorded qty]
    const defs = [
      [2, 2, 8, 85, 2.67, 70], [2, 2, 10, 105, 3.33, 96], [2, 2, 12, 125, 4, 64],
      [2, 3, 8, 130, 4, 88], [2, 3, 10, 160, 5, 140], [2, 3, 12, 190, 6, 72],
      [2, 4, 10, 210, 6.67, 58], [2, 4, 12, 250, 8, 40], [1, 6, 10, 150, 5, 36], [3, 3, 12, 330, 9, 18],
    ];
    const items = defs.map((d, i) => ({
      id: 'i' + (i + 1),
      description: `Coconut lumber ${d[0]}×${d[1]}×${d[2]}`,
      woodType: 'Coconut', thickness: d[0], width: d[1], length: d[2], unit: 'pcs',
      price: d[3], bf: d[4], active: true, createdAt: iso(20),
    }));
    const movements = [];
    let m = 0;
    const mv = (itemId, type, delta, note, userId, at) =>
      movements.push({ id: 'm' + ++m, itemId, type, delta, note, userId, at });
    defs.forEach((d, i) => {
      const open = Math.round(d[5] * 0.65);
      mv('i' + (i + 1), 'opening', open, 'Opening count when ORBIT was set up (sample)', 'u1', iso(14, 9));
      mv('i' + (i + 1), 'incoming', d[5] - open, 'Delivery received (sample)', 'u3', iso(3 + (i % 6), 10 + (i % 5)));
    });
    mv('i8', 'adjustment', -2, 'Cracked ends found during physical check', 'u1', iso(2, 15));
    mv('i10', 'cutting', -1, 'Cut into shorter lengths for a customer request', 'u3', iso(4, 14));

    const hist = (by, entries) => entries.map(([at, field, from, to, note]) => ({ at, by, field, from, to, note: note || '' }));
    const orders = [
      { n: 1, cust: 'Sample customer A', day: 9, mode: 'Pickup', addr: '', lines: [['i4', 20], ['i2', 10]], st: 'Completed', pay: 'Paid', ful: 'Delivered' },
      { n: 2, cust: 'Sample customer B', day: 6, mode: 'Delivery', addr: 'Purok 3, sample address', lines: [['i5', 30]], st: 'Completed', pay: 'Paid', ful: 'Delivered' },
      { n: 3, cust: 'Sample customer C', day: 3, mode: 'Delivery', addr: 'Sample barangay road', lines: [['i6', 24], ['i8', 12]], st: 'In preparation', pay: 'Partially paid', ful: 'Pending' },
      { n: 4, cust: 'Sample customer D', day: 2, mode: 'Pickup', addr: '', lines: [['i1', 16]], st: 'Ready', pay: 'Paid', ful: 'Pending' },
      { n: 5, cust: 'Sample customer E', day: 1, mode: 'Delivery', addr: 'Sample sitio, near the chapel', lines: [['i7', 10], ['i10', 4]], st: 'Confirmed', pay: 'Unpaid', ful: 'Pending' },
      { n: 6, cust: 'Sample customer F', day: 0, mode: 'Pickup', addr: '', lines: [['i3', 8]], st: 'Confirmed', pay: 'Unpaid', ful: 'Pending' },
      { n: 7, cust: 'Sample customer G', day: 5, mode: 'Pickup', addr: '', lines: [['i9', 6]], st: 'Cancelled', pay: 'Unpaid', ful: 'Pending' },
    ].map((o) => {
      const at = iso(o.day, 11);
      const items = o.lines.map(([id, qty], k) => {
        const it = items_by(id);
        return { id: `oi${o.n}_${k + 1}`, itemId: id, desc: `${it.woodType} lumber`, dims: dimsText(it), qty, price: it.price };
      });
      const h = [[at, 'created', '', 'Confirmed', 'Order recorded']];
      if (o.st !== 'Confirmed') h.push([iso(Math.max(o.day - 1, 0), 13), 'status', 'Confirmed', o.st, '']);
      if (o.pay !== 'Unpaid') h.push([iso(Math.max(o.day - 1, 0), 14), 'payment', 'Unpaid', o.pay, '']);
      if (o.ful !== 'Pending') h.push([iso(Math.max(o.day - 2, 0), 9), 'fulfillment', 'Pending', o.ful, '']);
      return {
        id: 'o' + o.n, ref: `ORD-${new Date(now).getFullYear()}-${String(o.n).padStart(4, '0')}`,
        customer: o.cust, date: at.slice(0, 10), mode: o.mode, address: o.addr, note: '',
        items, status: o.st, payment: o.pay, fulfillment: o.ful, deducted: false,
        createdBy: 'u2', createdAt: at, history: hist('u2', h),
      };
    });
    function items_by(id) { return items.find((x) => x.id === id); }
    function dimsText(it) { return `${it.thickness}″ × ${it.width}″ × ${it.length}′`; }

    return {
      version: 1,
      users, items, movements, orders,
      perms: JSON.parse(JSON.stringify(O.DEFAULT_PERMS)),
      rules: { reserveOpenOrders: true },
      counters: { item: items.length, movement: m, order: orders.length, user: users.length, line: 100, audit: 0, test: 0 },
      audit: [], tests: [], security: { lock: {} },
    };
  };
})();
