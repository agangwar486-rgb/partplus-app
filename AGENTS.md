# PartPulse project instructions

PartPulse is a solo-maintained billing, inventory, and customer khata application for auto parts and retail shops. Read this file and PLAN.md before making changes. Follow the current lifecycle stage and update PLAN.md when a milestone is completed or a design decision changes.

## Stack and layout

- Use a supported Node.js LTS release, Express, and vanilla HTML, CSS, and JavaScript.
- Use a local JSON file on the server as the persistent database.
- Keep server startup, middleware, and route registration in `server.js`.
- Put storage, validation, and business logic in `lib/`.
- Serve browser pages, styles, scripts, and assets from `public/`.
- Keep the runtime database and local storage files in `data/`, outside the static web root.
- Put automated tests and test fixtures in `test/`.

## Coding conventions

- Use ES modules for server code and two-space indentation. Use descriptive names, small functions, and explicit handling of errors.
- Keep route handlers focused on HTTP. Enforce inventory, billing, and khata rules in shared server-side functions.
- Validate and normalize incoming data on the server. Use parameter-independent validation for IDs and fields, and return consistent JSON errors with appropriate HTTP status codes.
- Use integer minor currency units for amounts and integer quantities for stock. Check that arithmetic stays within JavaScript's safe integer range.
- Generate stable IDs on the server and store timestamps in ISO 8601 UTC. Format money and dates for display in the browser.
- Render user-supplied text with safe DOM APIs such as textContent. Keep browser code and styles in their own files and use accessible labels and controls.
- Keep dependencies minimal. Update the lockfile when dependencies change.

## Data and change rules

- Keep one server process as the database writer. Serialize read-modify-write operations and replace the database file using a temporary file in the same directory.
- Commit invoice issuance, stock changes, and any credit entry in one database update. Reject insufficient stock before committing.
- Preserve issued invoices and ledger history. Record corrections as explicit reversals or adjustments.
- Version the database schema. Document and test changes that affect existing data and back up the file before migrating it.
- Keep runtime data, backups, credentials, and customer information out of version control. Use synthetic fixtures and temporary directories for tests.
- Keep changes scoped to the current task. Record design decisions in PLAN.md so future sessions can follow them.

## Testing commands

- Run the full suite from the project root with `node --test`.
- Run a specific test file with `node --test test/<file>.test.js`, replacing the placeholder with the actual filename.
- Use the built-in node:test runner and node:assert/strict. Cover critical business rules, storage failures, and HTTP flows as those features are added.
- Before handing off code changes, run the relevant tests and report any checks that could not be run.
