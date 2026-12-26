# PartPulse implementation plan

PartPulse helps a small auto parts or retail shop track stock, issue bills, and manage customer credit and repayments in a khata.

## Architecture

Express serves the static interface from `public/` and exposes a same-origin JSON API for parts, invoices, customers, and ledger activity. Browser JavaScript handles forms, display, and print views. The server validates inputs and calculates prices, stock changes, and balances.

Keep routes in `server.js` and business rules and persistence in `lib/`. Store a schema version and all records in one JSON database under `data/`. A single Node.js process serializes writes, validates the next state, and replaces the database via a temporary file in the same directory. A failed update leaves the prior committed state available. Run tests with isolated database files under temporary directories.

## Data models

| Model | Core fields and rules |
| --- | --- |
| Part / inventory | Stable ID, unique SKU, name, optional part number and vehicle fitment, unit sale price, quantity on hand, optional reorder level, active status, and timestamps. Record stock movements with part ID, signed quantity, reason, timestamp, and invoice reference when applicable. |
| Invoice / bill | Stable ID, unique invoice number, optional customer ID, issue time, line items, total, amount received at checkout, and amount charged to khata. Each line snapshots the SKU, name, quantity, and unit price. Require a customer for credit and commit invoice issuance with its stock movements and any khata charge. |
| Customer / khata | Customer ID, display name, optional phone, and timestamps. Ledger entries carry an ID, customer ID, entry type, signed amount, timestamp, and optional source reference or note. Charges increase the balance owed. Repayments reduce it. Derive balances from the ledger and keep corrections traceable. |

The backend uses INR and stores amounts as integer paise. It assigns sequential invoice numbers beginning with `PP-000001`. Selling prices exclude GST. Checkout applies a percentage discount to each line before GST and rounds the discount and GST to the nearest paise per line, with half paise rounded up. GST totals are recorded as a single amount without a jurisdiction-specific component split. Seed HSN codes and GST slabs are illustrative.

## Backend progress

The scaffold, JSON storage, and core inventory, billing, and khata APIs are implemented. The local database starts with five parts and two customers. The ignored `data/db.json` is initialized from the tracked `data/seed.json` when missing. The server defaults to `0.0.0.0:3000` and accepts `HOST` and `PORT` overrides for local and hosted environments.

- `/api/inventory` supports listing and creation. `/api/inventory/:id` supports retrieval, full replacement, and archival. Part prices are in paise.
- `/api/invoices` supports listing and checkout. Checkout accepts `items` with `partId` and `quantity`, optional `discountBps` where 100 basis points equals 1%, and optional `amountPaid` in paise. Omitting `amountPaid` records full payment. Supply `customerId` for any unpaid balance. Retrieve a bill at `/api/invoices/:id`.
- `/api/customers` lists customers and accepts a `name` and optional `phone` to create one. `/api/customers/:id/khata` returns the balance and history. POST an `amount` in paise and an optional `note` to `/api/customers/:id/khata/payments`.

The dashboard at `/` implements POS checkout and printing, inventory management, and customer creation and repayment. The summary counts inventory units and low-stock SKUs. Sales are the gross value of invoices issued on the current India Standard Time date. The POS and print view present GST as an intra-state CGST/SGST split, allocating any odd paise to SGST to match the stored invoice total. The browser and server use the same line-total calculation. Inventory updates can include the originally displayed stock quantity to reject edits that would overwrite a concurrent stock change.

Regression tests cover rejected checkouts, discount and GST rounding, repayments, low-stock thresholds, and database recovery. README.md documents local setup, tests, and data backup and restore. GitHub Actions installs dependencies and runs the suite on pushes and pull requests. Checkout idempotency and hosted deployment remain future work.

## Eight lifecycle stages

1. **Project setup** — Initialize version control, Node.js and Express, the agreed folder structure, package metadata, lockfile, and ignore rules. Verify the server starts and the test runner works.
2. **JSON persistence** — Define the initial schema, initialize storage, serialize writes, and implement safe replacement and recovery behavior. Test malformed data, interrupted writes, and concurrent updates.
3. **Parts and inventory** — Build part creation, search, editing, stock adjustments, and low-stock views. Verify SKU uniqueness and stock constraints.
4. **Billing and invoices** — Build checkout, server-calculated totals, and a printable bill. Verify stock deductions, stable invoice snapshots, and duplicate checkout handling.
5. **Customer khata** — Add customer lookup, credit sales, repayments, balances, and ledger history. Verify a credit sale commits the invoice, stock changes, and ledger charge together.
6. **Integration and release checks** — Exercise stock intake, checkout, credit, repayment, and print flows. Verify keyboard access, validation, and behavior with existing data. Run the full suite with `node --test`.
7. **Deployment and operations** — Choose a single-instance deployment with persistent writable storage. Document startup, access controls, backup, and restore. Smoke-test the deployment and verify data survives a restart.
8. **CI automation** — Configure CI to run `npm install` and `npm test` on pushes and pull requests. Keep runtime data and credentials out of CI and gate any deployment automation on passing checks.
