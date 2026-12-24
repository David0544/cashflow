# Project Guidelines

## Purpose

Personal finance dashboard and AI experimentation project using Firebase, Google Cloud, a home NAS (runs the bank scraper), and Firebase Genkit. Built for personal daily use and hands-on learning of production AI patterns (structured outputs, tool calling, evaluations, and observability).

## Code Style & Engineering Principles

* Write clean, readable, elegant and well-structured TypeScript.
* Reuse existing helpers and modules when sensible; avoid duplicated logic without creating premature shared packages.
* Keep code comments concise and strictly in English.
* Do not write obvious or redundant comments. Explain non-obvious invariants, edge cases, or why a specific constraint exists.
* Keep changes scoped to what was requested. Do not refactor unrelated code unless asked.

## Collaboration & Architecture Decisions

* Surface architectural trade-offs, ambiguities, or design choices to the user before locking them in.
* Ask concise questions when a decision affects data shape, security, external dependencies, or testing strategy.

## Testing & Verification

* Separate pure logic (normalization, ID generation, categorization rules, calculations) from external I/O (scrapers, Firestore, LLMs) so it can be unit-tested easily.
* Add or update tests with behavior changes and run the test suite before finishing a task.

## Documentation Map

* `docs/ARCHITECTURE.md` — system components, data flow, and runtime choices
* `docs/DATA_MODEL.md` — Firestore collections, document shapes, and idempotency
* `docs/TESTING.md` — test strategy, fixtures, emulators, and debugging workflow
* `docs/DECISIONS.md` — key architectural decisions and rationale
* `docs/DEPLOYMENT.md` — where the scraper runs (home NAS), GCP resources, runbook, and the current step-by-step status
* `docs/LOCALIZATION.md` — Hebrew/RTL localization: decisions, step-by-step status, how to translate a screen
