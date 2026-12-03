# ORBIT — Andrei Cocolumber

Lumber Inventory and Order Monitoring System · CSC 106 · Team ORBIT

ORBIT is a browser-based prototype built with plain HTML, CSS, and JavaScript. It uses IndexedDB for local browser storage and requires no build step or package installation.

## Run locally

1. Download or clone this repository.
2. Open the project folder in VS Code.
3. Open `index.html` with a local web server (VS Code Live Server is recommended).
4. Open the displayed address in a current version of Chrome, Edge, Firefox, or Safari.

You can also open `index.html` directly for basic testing, but some browser security features (including Web Crypto) require `localhost` or HTTPS.

## Publish with GitHub Pages

1. Create a GitHub repository and upload the contents of this project (the `index.html`, `css`, `js`, and `docs` paths must remain together).
2. In the repository, open **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**.
4. Select the `main` branch and `/ (root)` folder, then save.
5. Wait for GitHub Pages to publish and open the generated HTTPS URL.

No secrets or API keys are required for this prototype. Do not upload real customer, employee, inventory, or business data to the public demo repository.

## Demo accounts

| Role | Username | Password |
|---|---|---|
| Business Owner | `owner` | `owner123` |
| Cashier | `cashier` | `cashier123` |
| Stock Staff | `stock` | `stock123` |

These are public demonstration credentials, not production credentials. Change or remove them before any real deployment.

## Implemented controls

- Order creation validates required fields and whole-number quantities. It rejects an order when requested linked inventory exceeds the quantity available after existing undelivered order commitments.
- A delivered order is checked again against current stock. If stock is insufficient, the delivery status is not saved. Existing records already marked Delivered are treated as historically reconciled during upgrade, preventing accidental double deduction.
- Linked inventory is deducted through stock-movement records exactly once when fulfillment becomes **Delivered**. Merely marking an order **Released** does not deduct stock.
- Stock balances are calculated from movement records; there is no manually editable item balance.
- Login includes an arithmetic CAPTCHA challenge, salted PBKDF2 password hashes where Web Crypto is available, a five-attempt lockout, and a 15-minute idle sign-out.
- The interface uses responsive layouts for mobile, tablet, and desktop browsers.
- The source is separated into data, database, business logic, UI helpers, views, and app routing. Important business rules are commented in the source.

## Important security and hosting limitations

This is a **client-side academic prototype**, not a production multi-user inventory service. IndexedDB data is stored separately in each browser/device and is not synchronized between users. Browser-side login, role checks, and the arithmetic CAPTCHA can be inspected or bypassed by a determined user because there is no trusted server. A real deployment handling business data needs a backend API, server-side authentication and authorization, server-verified CAPTCHA (for example, Cloudflare Turnstile with secret verification on the server), database constraints/transactions, backups, HTTPS, and audit logging on the server. GitHub Pages can host the static demonstration but cannot provide those server-side protections by itself.

## Database

- Database: IndexedDB `orbit_db`
- Schema and relationships: [`docs/DATABASE.md`](docs/DATABASE.md)
- Inspect it in browser DevTools → Application/Storage → IndexedDB → `orbit_db`, or use **Admin → Database** in ORBIT.
- The database is local to one browser profile. See the security limitation above before using real data.

## Project structure

```text
index.html
css/styles.css
js/data.js             constants and sample data
js/spec.js             requirements, schema, and test cases
js/db.js               IndexedDB persistence layer
js/store.js            validation, stock, orders, permissions, and audit
js/ui.js               shared DOM/UI helpers
js/views-inventory.js  login, overview, inventory, movements
js/views-orders.js     orders, administration, project pages
js/views-tests.js      test log and database tools
docs/DATABASE.md       database structure and relationships
```

## Testing checklist

Use **Project → Test log** and record actual results on at least two browsers and on mobile/desktop screen sizes. In particular, test: insufficient stock at order creation; two orders competing for the same stock; insufficient stock at delivery; successful delivery deduction; repeated status updates (no second deduction); invalid/blank/negative/fractional quantities; CAPTCHA failure; and persistence after reload. The app does not mark tests as passed automatically.
