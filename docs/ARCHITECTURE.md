# Architecture Overview

Personal finance dashboard: bank and card transactions are scraped on a home NAS into Firestore, categorized with Gemini through Genkit, and shown in a web dashboard. Everything except the scraper runs in GCP/Firebase project `cashflow-517913` (region `me-west1`).

```
                       ┌──────────────────── Google Cloud / Firebase ─────────────────────┐
 GitHub ──push──▶ Cloud Build (test, build) ──▶ Artifact Registry (cashflow:<sha>, :latest) │
                       │      └─ build notice ─▶ Pub/Sub ─▶ recordBuild ─┐                  │
 Dashboard (Hosting) ──┼─▶ admin-only Functions ──┬─▶ Secret Manager     │                  │
   reads `commands`,   │   (users, bank           │   BANK_CREDENTIALS   ▼                  │
   `system_events` ◀───┤    accounts,             └─▶ Firestore: transactions, accounts,    │
   live (admins)       │    requestScrape)            scrape_state, system_events, commands │
 Cloud Scheduler ──────┼─▶ scheduledScrape ─────────▶ (commands)                            │
                       └──────────▲──────────────────────▲─────────────────▲──────────────┘
                                  │ pull image (daily)   │ listen, write   │ read logins
                       ┌──────────┴───────────┐  ┌───────┴─────────────────┴──────────────┐
                       │ NAS host cron:       │  │ NAS container "cashflow-scraper"       │
                       │ nas-update.sh 05:00  │─▶│ runs commands one at a time            │
                       └──────────────────────┘  └────────────────────────────────────────┘
```

The NAS is behind NAT: it only connects out. Nothing in the cloud calls it.

## Components

1. **Scraper Service (`scraper-service/`)**
   * Runs as a Docker container on a home QNAP NAS (ADR-005: Isracard blocks Google Cloud IPs). Cloud Build builds the image; the NAS host's `nas-update.sh` cron pulls `:latest` daily and swaps the container, rolling back if it fails to start (ADR-006).
   * Uses `israeli-bank-scrapers` (Puppeteer/Chromium) to fetch balances and transactions, reads logins from Secret Manager, writes normalized records to Firestore.
   * Takes work from Firestore `commands` through a live listener (ADR-011), and from `POST /run-scrape` (the old NAS scrape cron, removed once scheduled commands are verified). One scrape at a time; one failing account never stops the others.
   * Each account's range starts at its last successful scrape minus a 7-day overlap (60 days back on the first run, capped at 365). Env vars `SCRAPE_OVERLAP_DAYS`, `SCRAPE_FIRST_RUN_LOOKBACK_DAYS`, `SCRAPE_MAX_LOOKBACK_DAYS`; invalid values stop the container at startup.
   * Writes `system_events`: a start event when the container starts, a scrape event per run.
2. **Firestore** — the data store; collections in `docs/DATA_MODEL.md`. Browsers may only read `commands` and `system_events` (admins, live listeners); everything else goes through Functions.
3. **Cloud Functions (`functions/`, me-west1)** — admin-only callables check the caller's current Auth account (not the token) through `adminCallable`. Request and response types live in each module's `api.ts`, imported by the dashboard.
   * `refuseSignUp` (blocking): refuses every account a sign-in would create (ADR-008).
   * Users: `listUsers`, `addUser`, `setUserRole`, `setUserDisabled`, `deleteUser` (Auth accounts with a `role` claim; no changes to your own account).
   * Account credentials (`functions/src/credentials/`): `listCredentials`, `addCredential`, `updateCredential`, `removeCredential`, `revealCredential` rewrite `BANK_CREDENTIALS`. They run as their own service account `bank-accounts-fn` (ADR-010).
   * System history: `recordBuild` (Pub/Sub `cloud-builds`; only builds started by the trigger). The dashboard reads `system_events` directly.
   * Commands: `requestScrape` (Scrape now / Scrape all) and `scheduledScrape` (Cloud Scheduler, 06:00 Israel time, daily on days 1–5, then days 8, 11, …, 29) (ADR-011).
   * Account names: `renameAccount` sets or clears a scraped account's `displayName` (admin only).
   * Categorization (ADR-012): `applyRules` (publish rules sent from the admin's browser as the next live version, refused if live moved past the version the work started from; recompute every transaction's shown category) and `setManualCategory` (admin only); `classifyTransaction`, a Firestore trigger on every transaction write, derives `classification` from manual > live rules > AI and writes it only when it changed. The rule engine (`functions/src/categorization/rules.ts`) is pure, and the dashboard runs the same file for previews.
4. **Web Dashboard (`dashboard/`)** — React + Vite SPA on Firebase Hosting, https://cashflow-517913.web.app.
   * Google sign-in only, for accounts an admin created; `admin` and `viewer` roles (ADR-008).
   * Tabs: Home (admins and viewers; a date range, default this month: money out / in / net per currency, spending by category, income and outgoing transactions, and per account its next charge (earliest coming charge date and its total), pending purchases, balance when a bank reports one, and last update, all live from `transactions` and `accounts`; categories are the shown `classification`), Categories (admins only, ADR-012: a rule workbench kept in the browser's localStorage, with the editable rules table, Adjust rules (AI) (the model proposes rule additions, changes and deletions for the checked rows the rules get wrong; applied to the table, highlighted with the reason on hover, deleted rules listed with Restore), Evaluate (scores the rules against every transaction's label, manual else AI: manual contradictions, AI agreement, coverage, rule count and unused rules, the checked rows' result) saved to a history of the last 30 evaluations with ◀ ▶ to reopen one with its rules, Load live, and Apply (confirms how many transactions would change); below, every transaction loaded once and shown for a date range, with filters by description, account, category, source and "only rule disagreements" (a rule in the table matches and differs from the manual or AI category), a checkbox per row, Categorize by rules to show the rule result for the checked rows, Categorize by AI (with progress) to store the model's answer for them, the AI's answer as a dropdown whose change is stored as a manual category and marked, the shown category with its source, and "+ rule" to start a rule from a row) and Admin (admins only): System (what runs on the NAS, last successful scrape, warning after 5 days without one, history of builds, starts and scrapes, all live), Cards (name each scraped card or account, live), Account credentials (bank and card logins: masked, Show, add, change login, remove, Scrape now per account, Scrape all, live progress), Users (invited / active / disabled, add, role, disable, delete). A tab loads on first visit and stays mounted; Refresh reloads users and bank accounts.
   * Layering: `*-service.ts` is the only I/O, `use*.ts` hooks hold state, `*-view.ts` pure display rules (unit-tested), `ui/` components only render.
5. **AI categorization (`functions/src/categorization/ai/`, Genkit)** — a flow that assigns transactions a fixed category with Gemini on Vertex AI (ADR-007), run by the admin-only `categorizeWithAi` function from the Categories tab (Categorize by AI on the checked rows: up to 100 per call in batches of 25, two calls at a time; the answer goes to `ai`, and the trigger updates the shown category); a second flow, `adjustRules`, is run by `proposeRuleChanges` for Adjust rules (proposes rule operations, stores nothing). Genkit is loaded only inside those functions. `npm run genkit -w functions` opens the Genkit Dev UI on both flows. Deployed and verified against the real model (2026-12-21).

## Planned

* Merchant rules checked before the model, AI rule suggestions and a Review inbox in the dashboard (ADR-009).
* Categorization after each scrape (a Function on a `scrape_state` write, or a command step).
* Categories tab phase 4 (ADR-012): AI for unmatched. More tabs: Transactions (search, filter by amount), Ask (Genkit agent with read-only tools). Viewers get Firestore read rules for the data they see.

## Key Constraints

* Real personal data only; no demo or mock presentation layer (ADR-004).
* Bank sites change, ask for 2FA or lock accounts after failed logins: scrape sparingly, never retry a failed login blindly, and keep one account's failure from aborting the run.
* The Dockerfile's Puppeteer base image tag must equal the puppeteer version pinned by `israeli-bank-scrapers`; bump both together.
