# Testing & Debugging Strategy

## Goals

* Verify logic thoroughly without hitting live bank/credit-card portals on every run.
* Isolate pure domain logic so edge cases are fast, deterministic, and easy to debug.
* Reproduce tricky real-world cases (installments, refunds, foreign currency, pending-to-completed transitions, ambiguous merchant names) using saved fixtures.

## Test Layers

1. **Unit Tests (Pure Logic)**
   * Transaction ID generation and deduplication keys.
   * Amount/date/status normalization helpers.
   * Deterministic merchant rule matching before AI fallback.
   * Cashflow, anomaly, or aggregation calculations.
2. **Integration / Emulator Tests**
   * Firestore batch/merge behavior against the Firebase Emulator Suite (verifying idempotency and preservation of AI fields).
   * Flow input/output schema validation (Zod) with mocked model/scraper responses.
3. **Targeted Live / Evals Checks**
   * Manual/on-demand runs against real scraper outputs or Genkit evaluation datasets when tuning prompts, schemas, or scraper adapters.

## Debugging Workflow

* Capture sanitized JSON fixtures from real edge cases when a bug occurs.
* Add a regression test using that fixture before changing production code.
* Inspect intermediate inputs, normalized records, and structured outputs step by step rather than debugging blindly through end-to-end runs.

## Commands

* `npm test` — all unit and mock-based tests; no network, credentials, or emulator needed.
* `npm run typecheck` — builds `shared` first (`scraper-service` resolves `@finance-lab/shared` through its generated `.d.ts` files; `dist/` is not committed), then typechecks the service and all test files (`tsconfig.test.json`).
* `npm run build` — compiles both packages.
* `bash scraper-service/scripts/nas-update.test.sh` — tests the NAS update script against a fake `docker` (update, no-op, rollback, failed pull); no Docker needed. On Windows run it from Git Bash, or from PowerShell with `& "C:\Program Files\Git\bin\bash.exe" scraper-service/scripts/nas-update.test.sh`. Cloud Build runs it too.
* `node scraper-service/scripts/local-scrape.mjs [lookbackDays]` — manual live scrape from this machine with no Firestore writes; prints only counts and the purchase sign. Needs `npm run build` and `scraper-service/.local/credentials.json` (same JSON as the `BANK_CREDENTIALS` secret; `.local/` is git-ignored).

## Scraper Service Test Doubles

* **Pure logic** (`config`, `scrape-window`, `pending-cleanup`) is tested directly.
* **Firestore persistence** (`firestore.test.ts`) swaps `firebase-admin` for the in-memory `src/testing/fake-firestore.ts`, which models merge writes, batches, `==` queries and the `serverTimestamp`/`delete` sentinels. Extend it when the service starts using another Firestore feature.
* **Run orchestration** (`run-scrape.test.ts`) injects fake dependencies into `runScrape`; `index.ts` only wires real ones into Express.
* **Scraper wrapper** (`scraper.test.ts`) mocks `israeli-bank-scrapers`, so no browser is launched.
