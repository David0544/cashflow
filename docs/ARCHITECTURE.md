# Architecture Overview

Personal finance dashboard: bank and card transactions are scraped on a home NAS into Firestore, categorized with Gemini through Genkit, and shown in a web dashboard. Everything except the scraper runs in GCP/Firebase project `cashflow-517913` (region `me-west1`).

```
                       ┌──────────────────── Google Cloud / Firebase ─────────────────────┐
 GitHub ──push──▶ Cloud Build (test, build, deploy) ──▶ Artifact Registry (cashflow:<sha>)  │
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
                       │ nas-update.sh 15 min │─▶│ runs commands one at a time            │
                       └──────────────────────┘  └────────────────────────────────────────┘
```

Each push to `main` runs one Cloud Build pipeline (`cloudbuild.yaml`): tests, the scraper image, then a Firebase deploy of functions, hosting, Firestore rules and indexes (ADR-014). The image is rebuilt only when the scraper's files changed (fingerprint, ADR-021), and the NAS picks it up within 15 minutes; a scrape on an older image is marked "NAS out of date" in the history.

The NAS is behind NAT: it only connects out. Nothing in the cloud calls it.

## Components

1. **Scraper Service (`scraper-service/`)**
   * Runs as a Docker container on a home QNAP NAS (ADR-005: Isracard blocks Google Cloud IPs). Cloud Build builds the image; the NAS host's `nas-update.sh` cron pulls `:latest` every 15 minutes and swaps the container when it is not busy, rolling back if it fails to start (ADR-006, ADR-021). `GET /busy` on the container says whether a scrape or device trust is running.
   * Uses `israeli-bank-scrapers` (Puppeteer/Chromium) to fetch balances and transactions, reads logins from Secret Manager, writes normalized records to Firestore.
   * Takes work from Firestore `commands` through a live listener (ADR-011), and from `POST /run-scrape` (the old NAS scrape cron, removed once scheduled commands are verified). One scrape at a time; one failing account never stops the others.
   * Each account's range starts at its last successful scrape minus a 7-day overlap (60 days back on the first run, capped at 365). Env vars `SCRAPE_OVERLAP_DAYS`, `SCRAPE_FIRST_RUN_LOOKBACK_DAYS`, `SCRAPE_MAX_LOOKBACK_DAYS`; invalid values stop the container at startup.
   * Writes `system_events`: a start event when the container starts, a scrape event per run.
2. **Firestore** — the data store; collections in `docs/DATA_MODEL.md`. Browsers may only read `commands` and `system_events` (admins, live listeners); everything else goes through Functions.
3. **Cloud Functions (`functions/`, me-west1)** — admin-only callables check the caller's current Auth account (not the token) through `adminCallable`. Request and response types live in each module's `api.ts`, imported by the dashboard.
   * `refuseSignUp` (blocking): refuses every account a sign-in would create (ADR-008).
   * Users: `listUsers`, `addUser`, `setUserRole`, `setUserDisabled`, `deleteUser` (Auth accounts with a `role` claim; no changes to your own account).
   * Account credentials (`functions/src/credentials/`): `listCredentials`, `addCredential`, `updateCredential`, `removeCredential`, `revealCredential` rewrite `BANK_CREDENTIALS`. They run as their own service account `bank-accounts-fn` (ADR-010).
   * System history: `recordBuild` (Pub/Sub `cloud-builds`; only builds started by the trigger; records each release when queued, running and finished, in one document per build). The dashboard reads `system_events` directly.
   * Commands: `requestScrape` (Scrape…: the accounts listed, or all, from the last scrape or a chosen start date) and `scheduledScrape` (Cloud Scheduler, 06:00 Israel time, daily on days 1–5, then days 8, 11, …, 29) (ADR-011).
   * Account names: `renameAccount` sets or clears a scraped account's `displayName` (admin only).
   * Notes: `setNote` (admin only) sets or clears the free-text `note` of the selected transactions (`functions/src/notes`).
   * Categorization (ADR-013): `categorizeOnScrapeEnd` (a trigger on each scrape event in `system_events` that turns finished with at least one account scraped; it replaced `categorizeAfterScrape`, which ran after every scrape, failed ones included) (every transaction without a `classification`) and the admin-only `categorizeSelected` (the checked rows, as if new; rows set manually only when the admin chooses to reset them) categorize from the name map: names already in the map (`settings/merchant_categories`) take its entry, new names go to the AI once and their answers are saved in the map. Only the AI writes the map. `setCategory` (admin only) sets the selected transactions to one category, with a listed sub-category or none, manually (`byUser`); `resetCategory` (admin only) removes their classification; `editRules` (admin only, ADR-015) changes names' entries in the map (marked `byUser`) and rewrites the transactions each edit reaches, which then show a *Rule* badge. The planning is pure (`functions/src/categorization/names.ts`); the AI sits behind one `NameClassifier` interface (`classifier.ts`), for a future classifier package to replace. Each AI call has 90 s and no batch starts after 330 s, so a run always ends before the 540 s function timeout and saves what it got; each batch is logged. Each run is recorded in `system_events` (`categorize`) for the System tab. The categories list (ADR-016) is `settings/categories`: each run sends it to the AI, which must pick a listed sub-category (`resolveSubCategory` in `categories.ts` drops any other), and `editRules` accepts listed ones only. `editCategories` (admin only) moves a sub-category's rules and transactions to another, or removes an unused one. The dashboard's Categorization tab (formerly Rules) shows it above the rules.
4. **Web Dashboard (`dashboard/`)** — React + Vite SPA on Firebase Hosting, https://cashflow-517913.web.app.
   * Google sign-in only, for accounts an admin created; `admin` and `viewer` roles (ADR-008).
   * Tabs: Home (admins and viewers; a date range, default this month: money out / in / net per currency, spending by category, income and outgoing transactions, and per account its next charge (earliest coming charge date and its total), pending purchases, balance when a bank reports one, and last update, all live from `transactions` and `accounts`; categories are the transaction's `classification`), Transactions (admins and viewers, ADR-013: every transaction for a date range with filters by description, account and category, including "Needs category" and "Not categorized"; rows of an ask-each-time name still needing a category are highlighted; an AI or Manual badge per row; each row's category is read-only; admins select rows as in a file manager (a click selects only that row, Ctrl/⌘-click adds or removes one, Shift-click selects a range; on a touch screen a long press starts selection mode, in which taps add or remove rows until none is selected; selected rows are highlighted; a filter or date range that hides selected rows deselects them) and act on the selection from one action bar: Set category (one category for all of them, set manually), Categorize (from the name map), Reset (remove their categories, as if never categorized, after a confirmation; the next scrape categorizes them again), Select all and Clear; Categorize asks in a dialog whether to reset rows set manually when the selection holds some; each row's Edit, or a double-click, opens the transaction dialog: its details (read-only), its note, its own category and sub-category (set by hand), and its name's rule (remove the name from the map, ask each time, or a category with a sub-category and conditions on the memo text, the amount or both; Apply to future only, this transaction or all history, and Override manual; ADR-015); one Save writes what changed, the rule first, then the category, then the note), Rules (admins only, ADR-015: every name in the name map with its rule, who set it (AI or You), its transactions and how many of them were set manually, all live; search by name, filter by who set it and by rule; each name's Edit opens the same one-rule dialog, applied to future only or all history), Settings (admins only): Cards (name each scraped card or account, live), Account credentials (bank and card logins: masked, Show, add, change login, remove; Scrape… opens a dialog to tick the accounts (one whose last scrape failed starts unticked, with its error, its web addresses as links) and start from the last scrape or a chosen date, up to a year back; Trust device… picks the account for a device trust, whose SMS code box then opens in its row; live progress per row), Users (invited / active / disabled, add, role, disable, delete); and System (admins only: what runs on the NAS, last successful scrape, warning after 5 days without one, filters by kind and an "Errors only" checkbox (failed events and releases with no result, within the loaded pages), history of categorization runs (manual or after a scrape: how many categorized, new names from the AI, failed names and why), of releases (a running release shows a spinning mark and "Running…" until it finishes, then what each pipeline step did, and why a failed one failed; one with no result after the 30-minute pipeline timeout shows "?"), scraper starts on the NAS ("Updated (was <version>)" or "Restarted, same version", from the start before it) and scrapes, all live). A tab loads on first visit and stays mounted; Refresh reloads users and bank accounts.
   * Layering: `*-service.ts` is the only I/O, `use*.ts` hooks hold state, `*-view.ts` pure display rules (unit-tested), `ui/` components only render.
5. **AI categorization (`functions/src/categorization/ai/`, Genkit)** — a flow that answers, per merchant name, a fixed category and subcategory or `askEachTime` (the name alone cannot tell, e.g. PayPal, Bit) with Gemini on Vertex AI (ADR-007), called only for names not in the map (batches of 25 names, four calls at a time). Genkit is loaded only when a run has new names. `npm run genkit -w functions` opens the Genkit Dev UI on the flow.

## Planned

* A classifier package developed in a separate project, replacing the AI behind `NameClassifier` (ADR-013).
* Transactions tab: filter by amount. An Ask tab (Genkit agent with read-only tools).

## Key Constraints

* Real personal data only; no demo or mock presentation layer (ADR-004).
* Bank sites change, ask for 2FA or lock accounts after failed logins: scrape sparingly, never retry a failed login blindly, and keep one account's failure from aborting the run.
* The Dockerfile's Puppeteer base image tag must equal the puppeteer version pinned by `israeli-bank-scrapers`; bump both together.
