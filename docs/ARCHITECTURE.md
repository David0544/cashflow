# Architecture Overview

## High-Level Components

1. **Scraper Service (`scraper-service/`)**
   * Runs as a container on a home NAS (ADR-005; Isracard blocks Google Cloud IPs). The image is built by Cloud Build and is also deployable to Cloud Run.
   * Uses `israeli-bank-scrapers` to fetch account balances and transactions.
   * Reads credentials from Google Cloud Secret Manager and writes normalized records to Firestore.
   * Takes work from two places, one scrape at a time: Firestore `commands` (a live listener; the cloud cannot call the NAS, so the NAS listens) and `POST /run-scrape` (the NAS cron, until the schedule has fully moved to commands). Image updates stay outside the container: the NAS host's `nas-update.sh` cron pulls and swaps it (ADR-011).
2. **Firestore**
   * Central data store for accounts, transactions, merchant rules, and generated insights.
3. **AI & Backend Layer (Firebase Genkit, `categorizer/`)**
   * Categorization runs locally for now: `categorizer/src/cli.ts` categorizes all transactions without an `ai` field using Gemini on Vertex AI (ADR-007). Automation comes after the categories are checked.
   * Runs structured-output flows (e.g., transaction categorization with Zod) and tool-calling agent flows for querying and analyzing financial data.
   * Supports local inspection/evals and cloud observability.
4. **Web Dashboard (`dashboard/`)**
   * React + Vite single-page app on Firebase Hosting. Tabs today: Home and Admin (admins only). A tab loads its data on the first visit and stays mounted (hidden) after that, so switching tabs does not refetch; the Admin tab's Refresh button reloads all of its data. Admin has a System section (what runs on the NAS, last successful scrape, a warning after 5 days without one, and the history of builds, container starts and scrapes from `system_events`) a Bank accounts section (the scraper's logins: add, change login, remove; logins masked, Show reveals one for 30 seconds; last scrape result per account) and a Users section (status invited / active / disabled, add, change role, disable or enable, delete). Planned tabs: Review (inbox of rule suggestions and uncertain categories, ADR-009), Overview, Transactions, Rules, Ask (Genkit agent with read-only tools).
   * Google sign-in limited to accounts an admin created ahead of time, with `admin` and `viewer` roles in a custom claim (ADR-008). Reads Firestore directly under security rules; never writes.
   * UI components only render; session state, role checks and config parsing live in plain modules (`dashboard/src/auth/session.ts`, `dashboard/src/firebase/config.ts`) with unit tests.
5. **Cloud Functions (`functions/`, me-west1)**
   * Blocking function `refuseSignUp`: refuses every account a sign-in would create, so only accounts an admin pre-created can sign in (ADR-008). Admin-only callable functions `listUsers`, `addUser`, `setUserRole`, `setUserDisabled`, `deleteUser` behind the Admin tab; they check the caller's current account (not the token) and refuse changes to your own account. Their request and response types (`functions/src/users/api.ts`) are imported by the dashboard.
   * Admin-only `listBankAccounts`, `addBankAccount`, `updateBankLogin`, `removeBankAccount`, `revealBankLogin` read and rewrite the `BANK_CREDENTIALS` secret (new version, older ones destroyed). They run as their own service account, `bank-accounts-fn`, the only one besides the scraper's with access to the secret (ADR-010). The list never carries a password; `revealBankLogin` returns one account's login on demand and logs who asked.
   * Scrape commands (ADR-011): admin-only `requestScrape` (Scrape now for one account, or Scrape all) and `scheduledScrape` (Cloud Scheduler, every 3 days at 06:00 Israel time) write documents to Firestore `commands`. The scraper on the NAS listens to that collection and runs them one at a time; the dashboard follows progress live through a read rule for admins. `requestScrape` answers "already updated" for an account scraped successfully within 15 minutes.
   * `recordBuild` (Pub/Sub topic `cloud-builds`, which Cloud Build publishes to) records finished builds of the scraper trigger in `system_events` (Firebase's own deploy builds have no trigger and are skipped); `listSystemEvents` (admin-only) serves the history and status line. The scraper writes its own start and scrape events (best-effort: a failed write never fails a scrape). Later: admin actions (approve or reject review items) and Genkit flows for the dashboard.

## End-to-End Flow

1. Cloud Scheduler (every 3 days) or an admin's Scrape now / Scrape all writes a command to Firestore; the scraper on the NAS picks it up within seconds (see `docs/DEPLOYMENT.md`).
2. Scraper fetches raw account and transaction data and upserts to Firestore using deterministic IDs and merge semantics so existing AI enrichments are preserved.
3. New or updated transactions trigger Genkit classification flows (after checking deterministic merchant rules where applicable).
4. The frontend reads classified data and insights from Firestore and queries the Genkit agent for interactive analysis.

## Key Constraints

* No demo/mock presentation layer required; optimize for clarity, inspectability, and learning.
* Bank scraping can encounter UI changes, 2FA prompts, or partial account failures; one failing account should not abort the entire run.

## Scraper Service Deployment Requirements

These apply if the image is deployed to Cloud Run again; the Cloud Run service was deleted (ADR-005). The NAS setup is in `docs/DEPLOYMENT.md`.

* **No public access:** `/run-scrape` has no in-app auth. Deploy with `--no-allow-unauthenticated` and have Cloud Scheduler call it with an OIDC token for a service account holding `roles/run.invoker`.
* **Request timeout:** accounts are scraped sequentially (up to ~90s each), so set `--timeout` well above the 300s default (e.g. `900s`) and the Cloud Scheduler attempt deadline to match.
* **Memory:** `--memory 2Gi` for Chromium (see ADR-001).
* **Runtime identity:** the service account needs Secret Manager accessor on `BANK_CREDENTIALS` and Firestore write access. The project ID comes from the metadata server; `GOOGLE_CLOUD_PROJECT` is only needed to override it (e.g. local runs).
* **Schedule:** frequency is the Cloud Scheduler cron (e.g. `0 6 */3 * *` for roughly every 3 days). It does not affect coverage: each run scrapes from the account's last success minus the overlap, so irregular gaps are filled.
* **Scrape range env vars (optional):** `SCRAPE_OVERLAP_DAYS` (7), `SCRAPE_FIRST_RUN_LOOKBACK_DAYS` (60), `SCRAPE_MAX_LOOKBACK_DAYS` (365). Invalid values stop the container at startup.
* **Manual runs:** `/run-scrape` takes no parameters, so a manual trigger (e.g. a dashboard button that runs the Cloud Scheduler job immediately) behaves exactly like a scheduled one.
* **Puppeteer image:** the Dockerfile base image tag must equal the puppeteer version pinned by `israeli-bank-scrapers`; bump both together.
