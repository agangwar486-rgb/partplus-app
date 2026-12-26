# PartPulse Build Challenge evidence pack

PartPulse is a solo-built web application for Indian auto-parts and retail shops. It combines stock control, GST billing, and customer khata in a single local application. This pack maps the eight Build Challenge stages to the original Codex requests, repository changes, and verification results.

## Lifecycle evidence

The table links to verbatim prompt text in the appendix. Multiple stages shared prompts and commits. The Build Challenge model label requested for this pack is **GPT-5.2**. The conversation and Git history provide no independently verifiable per-turn model or reasoning-effort record, so the discipline column records observable engineering practices rather than claiming a verified model run.

| Stage | Exact prompt reference | Files created or modified | Git evidence | Observable reasoning discipline |
| --- | --- | --- | --- | --- |
| Understand | [P1](#p1--project-brief-and-planning) | `AGENTS.md`, `PLAN.md` | `c6d8a3f` | Established shop workflows, the solo-maintainer scope, and the local-first stack before coding. |
| Plan/Design | [P1](#p1--project-brief-and-planning) | `AGENTS.md`, `PLAN.md` | `c6d8a3f`, updated in `4d58975` | Specified ownership of routing, business rules, and storage. Linked invoice, inventory, and ledger changes in one transaction. |
| Scaffold/Setup | [P2](#p2--scaffold-and-core-backend) | `.gitignore`, `package.json`, `package-lock.json`, `data/seed.json`, local `data/db.json`, `server.js` | `c6d8a3f`. Runtime database is ignored. | Initialized Git, installed Express, seeded five parts and two customers, and checked startup. |
| Build/Implement | [P2](#p2--scaffold-and-core-backend), [P3](#p3--dashboard-and-pos) | `server.js`, `lib/{store,billing,inventory,khata,validation}.js`, `public/{index.html,styles.css,app.js}`, `PLAN.md` | `c6d8a3f` | Built server-authoritative POS, inventory CRUD, and khata. Checked customer creation, a discounted credit sale, invoice rendering, repayment, and the low-stock filter in the browser. |
| Test | [P2](#p2--scaffold-and-core-backend), [P3](#p3--dashboard-and-pos), [P4](#p4--tests-hardening-documentation-and-ci) | `test/{backend,shop-rules,store}.test.js` | `c6d8a3f`, `4d58975` | Used isolated databases and asserted HTTP responses, monetary values, and persisted state. Five tests passed locally after hardening. |
| Debug & Refine | [P4](#p4--tests-hardening-documentation-and-ci) | `lib/{billing,inventory,store}.js`, `public/{app,shop-rules}.js`, `test/`, `README.md`, `PLAN.md` | `4d58975` | Shared pricing rules, protected against stale stock edits, preserved paise precision, and checked that failed writes leave the database intact. |
| Deploy | [P5](#p5--local-startup-and-github-delivery), [P6](#p6--cloud-port-binding-and-evidence-update), [P7](#p7--live-deployment-and-ci-verification) | Git remote and upstream metadata, `server.js`, `README.md`, `PLAN.md`, `EVIDENCE_PACK.md` | `4d58975` was verified on `origin/main`. Commit `939a499` updates the listener. | Confirmed localhost startup and verified the public Render dashboard with an HTTP 200 response. |
| Automate | [P4](#p4--tests-hardening-documentation-and-ci), [P7](#p7--live-deployment-and-ci-verification) | `.github/workflows/ci.yml`, `package.json`, `README.md`, `PLAN.md`, `EVIDENCE_PACK.md` | `4d58975` for CI, `c6d8a3f` for npm scripts, and `939a499` for the verified run | Configured the same test command for local development and for each GitHub push and pull request, then confirmed a successful hosted run. |

### Commit references

- [Initial scaffold, backend, and dashboard](https://github.com/agangwar486-rgb/partplus-app/commit/c6d8a3fee64d38ba118ecf8dabb38d9e6bec462a) — `c6d8a3fee64d38ba118ecf8dabb38d9e6bec462a`
- [Testing, hardening, documentation, and CI](https://github.com/agangwar486-rgb/partplus-app/commit/4d589750279c7704b34c9679b57b5e9f35c111e8) — `4d589750279c7704b34c9679b57b5e9f35c111e8`

## Architectural consistency across Codex sessions

[AGENTS.md](AGENTS.md) specified ES modules, Express, vanilla browser code, test isolation, integer paise, and a single database writer. It placed routes in `server.js`, storage and business logic in `lib/`, and public assets in `public/`. [PLAN.md](PLAN.md) recorded the data models and the agreed billing conventions. The runtime database lives outside the static root and is initialized from a tracked synthetic seed.

The JSON store serializes writes and replaces the database through a temporary file. Checkout commits the invoice, stock movements, and any credit charge together. Invoice lines snapshot SKU, HSN, quantity, price, and GST slab. The ledger derives balances from charges and repayments. The POS and server share a line calculator so the preview uses the same discount and GST rounding as checkout.

## Test evidence

Run `npm test` from the repository root. It invokes `node --test` with `node:assert/strict`. The post-hardening run reported **5 passed, 0 failed**.

| Test file | Verified behavior |
| --- | --- |
| [backend.test.js](test/backend.test.js) | Serves the dashboard, creates customers, and exercises inventory CRUD. Rejects negative quantity and invalid discounts with no stock, invoice, or ledger changes. Allows exactly one of two concurrent checkouts for the last unit, rejects another out-of-stock order, and blocks stale inventory edits. Checks invoice totals and rejects Khata overpayments before recording a valid partial repayment. |
| [shop-rules.test.js](test/shop-rules.test.js) | Verifies half-paise rounding for discounts and GST, 100% discounts, and zero, even, and odd GST splits. The intra-state display allocates an odd paise to SGST, preserving the stored GST total. Low-stock alerts include the configured threshold and zero stock. |
| [store.test.js](test/store.test.js) | Confirms aborted and invalid updates leave the committed database intact, later writes still work, restart preserves data, and initialization leaves malformed JSON available for recovery. |

## GitHub CI and Render delivery

[The CI workflow](.github/workflows/ci.yml) runs on `push` and `pull_request`. It checks out the source on Ubuntu, sets up Node.js 24 with npm caching, then runs `npm install` and `npm test`. GitHub reported **success** for the `main` run at commit `939a49937cb0d4963ed089aa81b7e10815df22ac` on December 26, 2026. [Verified GitHub Actions run](https://github.com/agangwar486-rgb/partplus-app/actions/runs/51985882670)

The app was started locally with `npm start` at `http://127.0.0.1:3000`. The GitHub remote was confirmed at commit `4d58975` after the initial push. The public Render service returned **HTTP 200** and served the PartPulse shop dashboard on December 26, 2026. This verifies the live service. The deployed commit and the Render setting that gates deployment on CI remain unverified. [Live PartPulse dashboard](https://partplus-app.onrender.com)

For a Render handoff, connect the GitHub repository to a Node web service on `main` and use `npm install` to build and `npm start` to start it. Express now defaults to `0.0.0.0:3000` and honors an injected `PORT` or explicit `HOST`. Configure `PARTPULSE_DB_PATH` on a persistent writable disk and keep one writer. Use Render's **After CI Checks Pass** setting to gate live delivery on the GitHub checks. The app has no built-in authentication, so an internet-facing service handling real shop data requires access controls. [Render Express setup](https://render.com/docs/deploy-node-express-app) · [Render CI-gated deploys](https://render.com/docs/deploys#integrating-with-ci) · [Render persistent disks](https://render.com/docs/disks)

## Prompt appendix

Prompt text below preserves the wording of the corresponding user messages. Markdown transport escaping is normalized for readability.

### P1 — Project brief and planning

~~~text
I am starting a new solo web application project called "PartPulse" — a lightweight Auto Parts & Retail Shop Billing, Inventory, and Customer Khata (Credit Ledger) manager built with Node.js, Express, and vanilla HTML/CSS/JS using a local JSON database.

Before writing any application code:
1. Create an `AGENTS.md` file in the root directory that defines our tech stack, folder structure (`server.js`, `lib/`, `public/`, `data/`, `test/`), coding conventions, testing commands (`node --test`), and rules so you stay consistent across all sessions.
2. Create a `PLAN.md` file outlining the architecture, data models (Parts/Inventory, Invoices/Bills, Customer Khata), and the 8 lifecycle stages we will follow from setup to deployment and CI automation.
Do not create the app code yet—only `AGENTS.md` and `PLAN.md`.
~~~

### P2 — Scaffold and core backend

~~~text
Follow AGENTS.md and PLAN.md to implement the project scaffold and core backend:
1. Initialize a Git repository (`git init`), create a proper `.gitignore` (ignoring `node_modules/`), and set up `package.json` with `express` as the main dependency and `"start": "node server.js"`, `"test": "node --test"` scripts.
2. Create `data/db.json` pre-populated with realistic Indian auto parts sample data (e.g., Engine Oil, Brake Pads, Air Filter, Spark Plug, Chain Sprocket) with SKU, HSN code, GST slab (18% or 28%), buying/selling price, stock quantity, and low-stock threshold, plus 2 sample customers for Khata.
3. Build modular backend logic in `lib/store.js` (safe JSON read/write), `lib/billing.js` (accurate GST & discount calculation), and `lib/khata.js` (credit/payment tracking).
4. Create `server.js` with clean REST APIs for Inventory (GET, POST, PUT, DELETE), Bills/Invoices (GET, POST that auto-deducts stock and updates Khata if unpaid), and Customer Khata (GET, POST payment), serving static files from `public/`.
5. Install dependencies (`npm install`) and verify the server starts cleanly without errors.
~~~

### P3 — Dashboard and POS

~~~text
Follow AGENTS.md and PLAN.md to build a clean, modern, and responsive frontend UI inside `public/` (`index.html`, `styles.css`, `app.js`) using vanilla HTML, CSS, and JavaScript (no external frontend build tools needed):
1. Create a crisp dashboard layout with a top summary bar showing: Total Parts in Stock, Low-Stock Alerts count, Today's Sales (₹), and Pending Customer Khata (₹).
2. Add 3 clean navigation tabs:
  - **Quick Billing (POS):** Search/select parts, set quantity, apply discount %, choose payment status (Paid vs. Udhaar/Khata with customer selection), see live CGST/SGST breakdown, and generate a clean printable GST invoice modal.
  - **Inventory & Low-Stock:** View all auto parts with search/filter, highlight low-stock items in red/amber, and add/edit/delete parts easily.
  - **Customer Khata (Credit Ledger):** View customer balances, add new customers, and record partial or full Khata repayments with live updates.
3. Connect all UI actions to our existing REST APIs in `server.js`, handle empty/error states gracefully, and make sure `npm test` still passes.
4. Commit this stage to Git with a clear commit message (e.g., `feat: build responsive PartPulse dashboard, GST billing POS, and Khata UI`).
~~~

### P4 — Tests, hardening, documentation, and CI

~~~text
Follow AGENTS.md and PLAN.md to complete the Testing, Bug-Hardening, Documentation, and Automation lifecycle stages:
1. Expand `test/` using Node's built-in `node:test` and `node:assert` to cover edge cases: out-of-stock checkout prevention, negative quantity/discount validation, CGST/SGST rounding accuracy, Khata overpayment prevention, and low-stock threshold alerts.
2. Review the entire codebase (`server.js`, `lib/`, `public/`) for any subtle edge-case bugs or UI/API mismatches, fix them, and verify all tests pass with `npm test`.
3. Create a GitHub Actions CI workflow file at `.github/workflows/ci.yml` that automatically runs `npm install` and `npm test` on every push and pull request.
4. Create a clear, professional `README.md` explaining the problem PartPulse solves, features, tech stack, local setup instructions (`npm install && npm start`), and how to run tests (`npm test`).
5. Commit all changes to Git with a clean commit message (`test & ci: add comprehensive test suite, GitHub Actions CI, and README`).
~~~

### P5 — Local startup and GitHub delivery

~~~text
Start the server with npm start and give me the localhost URL
~~~

~~~text
Add remote origin [https://github.com](https://github.com) and push the main branch to github.
~~~

~~~text
Add remote origin [https://github.com](https://github.com) and push the main branch to GitHub.
~~~

~~~text
git remote add origin https://github.com/agangwar486-rgb/partplus-app.git
git branch -M main
git push -u origin main
~~~

~~~text
I completed the GitHub sign-in. Please verify that main was pushed to agangwar486-rgb/partplus-app, and retry the push if it didn’t go through.
~~~

### P6 — Cloud port binding and evidence update

~~~text
Fix `server.js` so the Express server binds to `process.env.HOST || '0.0.0.0'` (instead of `127.0.0.1`) on `process.env.PORT || 3000` so cloud hosts like Render can detect the open port. Also create `EVIDENCE_PACK.md` in the root documenting all 8 lifecycle stages, prompts used, files created, tests, CI automation, and `GPT-5.2` model discipline. Verify `npm test` passes, commit both changes to `main`, and push to `origin` (`git push origin main`).
~~~

### P7 — Live deployment and CI verification

~~~text
Update EVIDENCE_PACK.md and README.md with our verified live Render URL [https://partplus-app.onrender.com](https://partplus-app.onrender.com) mark deployment and CI as verified, commit to main, and push to origin.
~~~
