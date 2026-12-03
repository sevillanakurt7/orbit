# ORBIT — Database documentation

**Engine:** IndexedDB · database name `orbit_db` · schema version 1.
**Writes:** the application writes its browser-side tables together in a single IndexedDB read/write transaction.
**Scope:** local to one browser profile/device; it is not a shared server database.

## Tables and relationships

| Table | Primary key | Important fields | Relationships |
|---|---|---|---|
| `users` | `id` | name, username, role, active, password hash | role → `roles.role` |
| `roles` | `role` | name, permissions | Referenced by users |
| `items` | `id` | description, wood type, dimensions, unit, price, manual board-foot value, active | Referenced by movements and order items |
| `movements` | `id` | itemId, type, signed delta, note, userId, timestamp | itemId → `items.id`; userId → `users.id` |
| `adjustment_notes` | `id` | movementId, itemId, reason, resultingQty, timestamp, userId | movementId → `movements.id`; itemId → `items.id` |
| `orders` | `id` | unique ref, customer, date, mode, address, status, payment, fulfillment, deducted, createdBy | createdBy → `users.id` |
| `order_items` | `id` | orderId, line, itemId, description, dimensions, qty, price | orderId → `orders.id`; itemId → `items.id` when linked |
| `status_history` | `id` | orderId, sequence, field, from, to, note, user, timestamp | orderId → `orders.id`; by → `users.id` |
| `settings` | `key` | business rules, counters, security metadata | Application settings |
| `audit_log` | `id` | timestamp, userId, username, action, detail | userId → `users.id` |
| `test_results` | `id` | test case, result, tester, userId, timestamp, note, browser | userId → `users.id` |

## Stock and order integrity rules

1. **No stored stock balance.** On-hand quantity is calculated by summing `movements.delta` for each item.
2. **Positive quantities only.** Stock movement quantities must be whole numbers and non-zero; incoming stock must be positive. Removals cannot reduce stock below zero.
3. **Order acceptance check.** Requested quantities are aggregated by inventory item and checked against on-hand stock less quantities committed to other undelivered, non-cancelled orders. An order that exceeds availability is rejected before it is saved.
4. **Delivery check.** Inventory is checked again before an order can be marked Delivered. If any linked item is short, neither the status nor any movement is written.
5. **Exactly-once deduction.** When fulfillment first changes to Delivered, one negative movement per linked item is written and `orders.deducted` is set. Further status edits do not deduct stock again.
6. **Legacy data upgrade.** Existing orders already marked Delivered are treated as historically reconciled so the new rule does not deduct their stock a second time.
7. **Unique values.** IndexedDB unique indexes protect usernames and order references.
8. **Password storage.** Passwords use salted PBKDF2-SHA256 hashes when Web Crypto is available.

## Source map

- `js/data.js` — constants, roles, and sample data
- `js/spec.js` — schema display, requirements, and test cases
- `js/db.js` — IndexedDB creation, loading, and atomic writes
- `js/store.js` — validation, stock calculations, order rules, permissions, and audit
- `js/ui.js` — DOM helpers, dialogs, formatting, and notifications
- `js/views-*.js` — application screens
- `js/app.js` — routing, shell, and idle sign-out

## Security limitation

IndexedDB, client-side authorization, and the arithmetic login CAPTCHA are suitable only for a classroom/demo prototype. A production system needs server-side identity, authorization, CAPTCHA verification, database constraints, transaction handling, backups, and centralized audit records.
