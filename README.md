# PartPulse

PartPulse gives small Indian auto-parts and retail shops one place to bill sales, track stock, and manage customer khata (credit balances). Checkout updates inventory and records any unpaid amount against the customer in one operation.

**Live deployment:** [PartPulse on Render](https://partplus-app.onrender.com) returned HTTP 200 and served the PartPulse dashboard on December 26, 2026.

## Features

- **Dashboard** with stock on hand, low-stock alerts, today's invoice sales, and outstanding customer credit.
- **Quick Billing** with part search, quantities, discounts, paid or khata checkout, and a printable invoice with a CGST/SGST breakdown.
- **Inventory** with searchable parts, SKU and HSN fields, buying and selling prices, and configurable low-stock thresholds. An alert appears when stock is at or below the threshold.
- **Customer Khata** with customer records, credit and repayment history, and partial or full repayments.

## Tech stack

Node.js and Express serve the REST API and the vanilla HTML, CSS, and JavaScript frontend. A local JSON file stores the data. There is no frontend build step or separate database service.

## Run locally

Install Node.js 24 LTS, then run these commands from the project root.

```sh
npm install
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). On first startup, the app creates `data/db.json` with five sample parts and two sample customers. Set `PORT` to change the port or `PARTPULSE_DB_PATH` to use a different writable database location.

The app listens on all IPv4 interfaces by default so a cloud host can reach it. For local-only use, set `HOST=127.0.0.1`. The app has no user authentication. Use a single process per database file. For a local backup, stop the app and copy `data/db.json` to a safe location. To restore, stop the app, replace the database file with that backup, then restart. The runtime database is Git-ignored.

## Billing conventions

The app stores INR amounts in paise. Selling prices exclude GST, and a percentage discount reduces each line before GST is calculated. The invoice displays an intra-state split with any odd GST paise assigned to SGST. Daily sales follow India Standard Time. The seed uses illustrative HSN codes and GST slabs, and the printout uses the PartPulse name without configurable supplier registration details.

## Run tests

```sh
npm test
```

The suite uses Node's built-in test runner and assertions. HTTP tests start an isolated server on a temporary loopback port and use a temporary database. GitHub Actions installs dependencies and runs the same suite on every push and pull request.

**Verified CI:** The `main` workflow passed for commit `939a499`. [Successful GitHub Actions run](https://github.com/agangwar486-rgb/partplus-app/actions/runs/51985882670)
