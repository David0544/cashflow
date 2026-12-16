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

* `npm test` — all unit tests (shared normalization, scraper config parsing).
* `npm run typecheck` — builds `shared` first, because `scraper-service` resolves `@finance-lab/shared` through its generated `.d.ts` files (`dist/` is not committed).
* `npm run build` — compiles both packages.
