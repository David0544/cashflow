# Testing & Debugging Strategy

## Approach

* Pure logic (normalization, IDs, scrape windows, request parsing, permission checks, display rules) lives in modules without I/O and is unit-tested directly.
* I/O (Firestore, Secret Manager, Auth, the scraper library, the browser SDK) sits in thin modules; orchestration takes it as injected dependencies so it is tested with fakes.
* No test hits a bank, Gemini or a real Firebase project. Live checks are manual (below).
* When a real-world case breaks something, save a sanitized fixture and add a regression test before fixing.

## Commands

* `npm test` — every unit test (Vitest, Node). No network or credentials. Cloud Build runs it on each push.
* `npm run typecheck` — builds `shared` first (the other packages resolve `@finance-lab/shared` through its generated `.d.ts`), then typechecks every package and all test files (`tsconfig.test.json`; dashboard tests compile under `dashboard/tsconfig.json`).
* `npm run build -w dashboard` / `npm run build -w functions` — what the Firebase predeploy hooks run.
* `bash scraper-service/scripts/nas-update.test.sh` — the NAS update script against a fake `docker` (update, no-op, rollback, failed pull). On Windows: Git Bash, or `& "C:\Program Files\Git\bin\bash.exe" scraper-service/scripts/nas-update.test.sh`. Cloud Build runs it too.
* `node scraper-service/scripts/local-scrape.mjs [lookbackDays]` — live scrape from the dev PC with no Firestore writes; prints only counts. Needs `npm run build` and `scraper-service/.local/credentials.json` (same JSON as `BANK_CREDENTIALS`; git-ignored).
* `npm run genkit -w functions` — the Genkit Dev UI on the categorizing flow: run it on hand-written names against the real model and inspect each call's trace. Needs `gcloud auth application-default login` and `$env:GOOGLE_CLOUD_PROJECT = "cashflow-517913"`.

## Test Doubles by Package

* **scraper-service:** `firestore.test.ts` swaps `firebase-admin` for the in-memory `src/testing/fake-firestore.ts` (merge writes, batches, `==` queries, `serverTimestamp`/`delete`; extend it when the service uses more). `runScrape` and `createCommandRunner` take injected dependencies; `index.ts` only wires real ones. `scraper.test.ts` mocks `israeli-bank-scrapers`. `bank-companies.test.ts` checks the Settings tab's bank list against the library's `SCRAPERS` table.
* **functions:** each module's `logic.ts` (request parsing, decisions, document shapes) is tested; `handlers.ts` and `secret-store.ts` are thin and untested.
* **dashboard:** `*-view.ts`, `session.ts`, `navigation.ts`, `format.ts` are tested in Node; services, hooks and components are not (no DOM tests).
* **Categorization (`functions/src/categorization/`):** `names.ts` (the map lookup, categorizing as new, merging AI answers only for missing names, and manual categories) and `logic.ts` (request parsing) are pure and tested directly; in `ai/`, `prompt`, `reconcile`, `batches` and `classifier` directly, and `flow.test.ts` runs the real Genkit flow against a fake model (`ai.defineModel`). The dashboard's filters and the "Reset them too?" question (`dashboard/src/transactions/transactions-view.ts`) are pure and tested. The Firestore reads and writes in `handlers.ts` are checked on the real project.

## Not Covered Yet

* **Firestore security rules:** testing them needs the Firebase Emulator Suite, which needs Java (not installed). The read rules (`commands`, `system_events` for admins; `transactions`, `accounts` for admins and viewers) are checked by hand: an admin sees the live history and scrape progress (the `commands` rule was confirmed 2026-12-21 after a rules redeploy); a viewer cannot read them, but sees the Home tab; an account without a role sees nothing. Emulator tests (`@firebase/rules-unit-testing`) are still worth adding once Java is installed, before any rule gets more complex than a role check.
* **Firestore transactions and listeners** (`claimCommand`, `watchPendingCommands`, `enqueueScrape`): no tests; they are checked by using them on the real project.

## Manual Checks After a Change

* System tab: a new build shows ✓ with its version; after the NAS update, a "Scraper" row "Updated (was <old version>)" with the same version.
* Scrape… with one account ticked: Waiting → Scraping → ✓ in its row, and a "manual" scrape event in the history. With a start date, the event's result starts that day.
