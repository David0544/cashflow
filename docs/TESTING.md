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
* `npm run build` — compiles all packages.
* `bash scraper-service/scripts/nas-update.test.sh` — tests the NAS update script against a fake `docker` (update, no-op, rollback, failed pull); no Docker needed. On Windows run it from Git Bash, or from PowerShell with `& "C:\Program Files\Git\bin\bash.exe" scraper-service/scripts/nas-update.test.sh`. Cloud Build runs it too.
* `npm run categorize -w categorizer -- --dry-run --limit 10` — categorizes uncategorized Firestore transactions with the real model and prints the answers without saving. Drop `--dry-run` to save. Needs Google credentials (see `categorizer/README.md`); costs a fraction of a cent per run.
* `npm run dev -w categorizer` — opens the Genkit Dev UI to run the `categorizeTransactions` flow by hand and inspect the prompt, the model reply and token use.
* `node scraper-service/scripts/local-scrape.mjs [lookbackDays]` — manual live scrape from this machine with no Firestore writes; prints only counts and the purchase sign. Needs `npm run build` and `scraper-service/.local/credentials.json` (same JSON as the `BANK_CREDENTIALS` secret; `.local/` is git-ignored).

## Scraper Service Test Doubles

* **Pure logic** (`config`, `scrape-window`, `pending-cleanup`) is tested directly.
* **Firestore persistence** (`firestore.test.ts`) swaps `firebase-admin` for the in-memory `src/testing/fake-firestore.ts`, which models merge writes, batches, `==` queries and the `serverTimestamp`/`delete` sentinels. Extend it when the service starts using another Firestore feature.
* **Run orchestration** (`run-scrape.test.ts`) injects fake dependencies into `runScrape`; `index.ts` only wires real ones into Express.
* **Scraper wrapper** (`scraper.test.ts`) mocks `israeli-bank-scrapers`, so no browser is launched.

## Categorizer Test Doubles

* **Pure logic** (`prompt`, `reconcile`) is tested directly; `reconcile` is what guarantees each input gets at most one answer and unknown ids are dropped.
* **Flow** (`flow.test.ts`) runs the real Genkit flow, including its structured-output parsing and Zod validation, against a fake model registered with `ai.defineModel`; no network or credentials.
* **Run orchestration** (`run.test.ts`) injects fake load/categorize/save functions into `categorizeUncategorized`; `cli.ts` only wires in Firestore and the real flow.
