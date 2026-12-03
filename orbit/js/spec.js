/* ORBIT — specification data used by the Database, Security and Project pages.
 * Source: LW5 SRS v1.1 (§3 requirements, §6.1 data entities, §9 traceability matrix).
 */
(function () {
  const O = window.ORBIT;

  /* ---------- database schema (SRS §6.1 → tables) ---------- */
  O.SCHEMA = [
    { table: 'users', entity: 'User', key: 'id', fields: 'name, username (unique), role, active, pw {algo, salt, iter, hash}', fks: 'role → roles.role' },
    { table: 'roles', entity: 'Role / Permission', key: 'role', fields: 'name, permissions[]', fks: '' },
    { table: 'items', entity: 'Inventory Item', key: 'id', fields: 'description, woodType, thickness, width, length, unit, price, bf (manual), active, createdAt', fks: '' },
    { table: 'movements', entity: 'Stock Movement', key: 'id', fields: 'itemId, type, delta (signed qty), note, userId, at', fks: 'itemId → items.id · userId → users.id' },
    { table: 'adjustment_notes', entity: 'Adjustment Note', key: 'id', fields: 'movementId, itemId, reason, resultingQty, at, userId', fks: 'movementId → movements.id · itemId → items.id' },
    { table: 'orders', entity: 'Order', key: 'id', fields: 'ref (unique), customer, date, mode, address, note, status, payment, fulfillment, deducted, createdBy, createdAt', fks: 'createdBy → users.id' },
    { table: 'order_items', entity: 'Order Item', key: 'id', fields: 'orderId, line, itemId (or desc), desc, dims, qty, price', fks: 'orderId → orders.id · itemId → items.id' },
    { table: 'status_history', entity: 'Status History', key: 'id', fields: 'orderId, seq, field, from, to, note, by, at', fks: 'orderId → orders.id · by → users.id' },
    { table: 'settings', entity: 'Owner business rules & counters', key: 'key', fields: 'value', fks: '' },
    { table: 'audit_log', entity: 'Security audit trail', key: 'id', fields: 'at, userId, username, action, detail', fks: 'userId → users.id' },
    { table: 'test_results', entity: 'Test evidence (TC log)', key: 'id', fields: 'tcId, result, tester, userId, at, note, browser', fks: 'userId → users.id' },
  ];
  O.SCHEMA_NOTE = 'The SRS “Summary” entity has no table: summaries are always calculated from the saved tables above, never stored.';

  /* ---------- quality requirements (SRS §3.x) ---------- */
  O.NFRS = [
    ['NFR-01', 'Security', 'Authentication before any protected record', 'Only the sign-in screen is reachable while logged out. Five wrong passwords lock that username for 60 seconds, and sessions end after 15 idle minutes. Passwords are stored as salted PBKDF2 hashes; login includes an arithmetic CAPTCHA challenge (client-side prototype control).', 'Login · Admin → Security & audit', 'TC-016'],
    ['NFR-02', 'Authorization', 'Role-based permissions', 'Each role has owner-editable permissions. Rules are enforced on screens and again inside the data functions, so typing a URL does not bypass them.', 'Admin → Permissions', 'TC-017'],
    ['NFR-03', 'Usability', 'Clear labels, consistent workflow', 'Same dialog and form pattern everywhere, plain-language labels, phone-size layout. A usability session with real users is still needed.', 'Whole app', 'TC-018'],
    ['NFR-04', 'Performance', 'Lists in ≤ 3 s for up to 1,000 records', 'The Test log has a measured check that builds the inventory and order lists with 1,000 synthetic records and reports milliseconds.', 'Project → Test log → Performance check', 'TC-019'],
    ['NFR-05', 'Reliability', 'Reject invalid stock transactions', 'Missing fields, zero, negative, fractional, over-removal and insufficient-stock order quantities are rejected before saving. Delivery rechecks stock and deducts exactly once.', 'Receive / Adjust stock dialogs', 'TC-020'],
    ['NFR-06', 'Data integrity', 'Balances change only through movements', 'Items store no quantity. Balances are summed from the movements table, and the integrity check proves it.', 'Admin → Database → Integrity check', 'TC-021'],
    ['NFR-07', 'Maintainability', 'Organized code, documented database', 'Separate files per layer, an in-app schema viewer with relationships, and docs/DATABASE.md.', 'Admin → Database · docs/DATABASE.md', 'TC-022'],
    ['NFR-08', 'Compatibility', 'Mobile and desktop browsers', 'Responsive layout; each test result records the browser used, so two-browser evidence is collected automatically.', 'Project → Test log', 'TC-023'],
  ];

  /* ---------- test cases (IDs from SRS §9; steps drafted from SRS acceptance criteria) ---------- */
  O.TESTS = [
    { id: 'TC-001', covers: 'FR-001', title: 'Create, view and edit a lumber item', route: '#/inventory', steps: 'Inventory → New item → enter type, size, unit, price → Save. Open it, then Edit and change the price.', expected: 'Item appears in the list and detail page; edits persist after reload.' },
    { id: 'TC-002', covers: 'FR-002', title: 'Record incoming stock', route: '#/movements', steps: 'Receive stock → choose an item → quantity 10 → Save.', expected: 'A movement is saved and the recorded balance rises by 10.' },
    { id: 'TC-003', covers: 'FR-003', title: 'View recorded on-hand and available quantities', route: '#/inventory', steps: 'Open Inventory and an item detail page.', expected: 'On-hand shown per item. Available equals on-hand minus quantities committed to undelivered, non-cancelled orders.' },
    { id: 'TC-004', covers: 'FR-004', title: 'Enter a board-foot value manually', route: '#/inventory', steps: 'Edit an item → type a board-foot value → Save → open detail.', expected: 'Value displays exactly as typed; ORBIT never calculates or changes it.' },
    { id: 'TC-005', covers: 'FR-005', title: 'Movement records show required details', route: '#/movements', steps: 'Open Movements and inspect the latest entries.', expected: 'Each row shows item, type, quantity change, date/time, note and the user.' },
    { id: 'TC-006', covers: 'FR-006', title: 'Cutting-related adjustment with note', route: '#/movements', steps: 'Adjust stock → Cutting adjustment → remove 1 → try without a note, then with a note.', expected: 'Rejected without a note; saved with the note and resulting quantity when valid.' },
    { id: 'TC-007', covers: 'FR-007', title: 'Create a confirmed customer order', route: '#/orders/new', steps: 'New order → customer, date, one lumber line → Record order.', expected: 'Order is saved as Confirmed and can be opened again.' },
    { id: 'TC-008', covers: 'FR-008', title: 'Unique order reference', route: '#/orders', steps: 'Record two orders.', expected: 'Each receives a different ORD-year-number reference.' },
    { id: 'TC-009', covers: 'FR-009', title: 'Update order status', route: '#/orders', steps: 'Open an order → Update status → choose a new order status.', expected: 'New status shows and the change appears in the status history.' },
    { id: 'TC-010', covers: 'FR-010', title: 'Record payment status', route: '#/orders', steps: 'Update status → set payment to Partially paid, then Paid.', expected: 'Payment status saved with history. No payment is processed.' },
    { id: 'TC-011', covers: 'FR-011', title: 'Record released / delivered', route: '#/orders', steps: 'Update status → release to Released, then Delivered.', expected: 'Released status does not deduct stock. Delivered status deducts linked stock exactly once; insufficient stock blocks delivery.' },
    { id: 'TC-012', covers: 'FR-012', title: 'Search inventory by type and size', route: '#/inventory', steps: 'Type “2x3” in search; use the wood type and length filters.', expected: 'Only matching items are listed.' },
    { id: 'TC-013', covers: 'FR-013', title: 'Search orders', route: '#/orders', steps: 'Search by reference and customer; filter by status and payment.', expected: 'Only matching orders are listed.' },
    { id: 'TC-014', covers: 'FR-014', title: 'Basic summaries', route: '#/', steps: 'Open Overview as owner.', expected: 'Counts and quantities are shown and labelled as recorded balances.' },
    { id: 'TC-015', covers: 'FR-015', title: 'History shows responsible user', route: '#/movements', steps: 'Make a movement and a status change, then view their history.', expected: 'Each entry names the user and time.' },
    { id: 'TC-016', covers: 'FR-016 · NFR-01', title: 'Authentication required', route: '#/inventory', steps: 'Sign out and open #/inventory. Try a wrong password. Try five wrong passwords.', expected: 'Records are not visible logged out; wrong password refused; username locked after five failures.' },
    { id: 'TC-017', covers: 'NFR-02', title: 'Role-based permissions', route: '#/admin', steps: 'Sign in as cashier and as stock staff; visit each page and try each button. Change a permission in Admin and repeat.', expected: 'Pages and buttons match each role’s permissions, including when typing URLs directly.' },
    { id: 'TC-018', covers: 'NFR-03', title: 'Usability on phone and desktop', route: '#/', steps: 'Ask a test user to record stock and an order on a phone-size screen without help.', expected: 'Core tasks are completed without developer assistance.' },
    { id: 'TC-019', covers: 'NFR-04', title: 'List performance with 1,000 records', route: '#/project/tests', steps: 'Run the Performance check on this page.', expected: 'Each list renders in 3,000 ms or less.' },
    { id: 'TC-020', covers: 'NFR-05', title: 'Reject invalid transactions', route: '#/movements', steps: 'Try blank, zero, negative, fractional and too-large quantities; an adjustment without a note; a delivery order without an address.', expected: 'Every invalid attempt is refused with a clear message. Orders exceeding available stock are rejected; delivery rechecks stock.' },
    { id: 'TC-021', covers: 'NFR-06', title: 'Balances change only through movements', route: '#/admin', steps: 'Admin → Database → Run integrity check. Look for any screen that edits a quantity directly.', expected: 'All checks pass and no direct quantity edit exists.' },
    { id: 'TC-022', covers: 'NFR-07', title: 'Organized code and documented database', route: '#/admin', steps: 'Review Admin → Database, docs/DATABASE.md and the js/ folder.', expected: 'Entities, keys and relationships are documented; code is split by layer.' },
    { id: 'TC-023', covers: 'NFR-08', title: 'Works on two modern browsers', route: '#/project/tests', steps: 'Repeat the core tests on two different browsers (for example Chrome and Edge) and record each result.', expected: 'Core tests pass on at least two browsers (browser name is recorded automatically).' },
  ];

  // FR → test cases (SRS §9 traceability matrix)
  O.FR_TC = {
    'FR-001': ['TC-001'], 'FR-002': ['TC-002'], 'FR-003': ['TC-003'], 'FR-004': ['TC-004'],
    'FR-005': ['TC-005', 'TC-015'], 'FR-006': ['TC-006'], 'FR-007': ['TC-007'], 'FR-008': ['TC-008'],
    'FR-009': ['TC-009'], 'FR-010': ['TC-010'], 'FR-011': ['TC-011'], 'FR-012': ['TC-012'],
    'FR-013': ['TC-013'], 'FR-014': ['TC-014'], 'FR-015': ['TC-005', 'TC-015'], 'FR-016': ['TC-016', 'TC-017'],
  };
})();
