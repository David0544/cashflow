# Architectural Decisions

Decisions are numbered and referenced from code and other docs; a superseded one stays, marked, so its number keeps meaning the same thing.

## ADR-001: One GCP/Firebase Project for Everything

* **Decision:** Keep the scraper's cloud resources, Firestore, Functions, Hosting and Auth in one GCP/Firebase project (`cashflow-517913`). The scraper itself first ran on Cloud Run; that part is superseded by ADR-005.
* **Rationale:** Keeps IAM, Firestore and Secret Manager wiring simple for a personal project.

## ADR-002: Credentials in Secret Manager

* **Decision:** Store bank and credit-card credentials in Google Cloud Secret Manager, never in source code, `.env` files committed to git, or Firestore.
* **Rationale:** Protects sensitive financial credentials and allows updating secrets without rebuilding container images.

## ADR-003: Deterministic IDs & Merge Upserts for Transactions

* **Decision:** Compute deterministic transaction IDs and upsert with `merge: true`.
* **Rationale:** Prevents duplicate transactions across scheduled runs and preserves existing AI categorization when transaction metadata updates.

## ADR-004: No Demo/Mock Presentation Layer

* **Decision:** Skip synthetic showcase/demo modes and focus on real personal data, clean architecture, and AI engineering workflows.
* **Rationale:** Maximizes learning velocity and keeps the codebase focused on actual system behavior.

## ADR-005: Run the Scraper on a Home NAS Instead of Cloud Run

* **Decision:** Run the same scraper image on a home QNAP NAS (Docker, NAS cron) instead of Cloud Run. Secret Manager, Firestore, Cloud Build and Artifact Registry stay in GCP. This supersedes the runtime part of ADR-001.
* **Rationale:** Isracard's login page rejects requests from Google Cloud egress IPs, while the identical code and image work from the home IP. An Israeli residential proxy would keep it in the cloud but costs money and routes bank logins through a third party.
* **Consequences:** The NAS authenticates with a JSON key for the least-privilege runtime service account. The service has no in-app auth and is published only on `127.0.0.1`. Cloud services cannot call the NAS, so anything the cloud starts reaches it through Firestore (ADR-011). See `docs/DEPLOYMENT.md`.
## ADR-006: NAS Pulls `latest` on a Schedule for Continuous Deployment

* **Decision:** Cloud Build runs typecheck and tests, then pushes each passing build as `:<commit-sha>` and `:latest`. A daily NAS cron job (`nas-update.sh`) pulls `:latest` and recreates the container only when the image changed, rolling back to the previous image if the new one does not start.
* **Rationale:** The cloud cannot reach the NAS, so deployment has to be pull-based. A small script was chosen over Watchtower to avoid a third-party container with full Docker access and a registry key stored permanently in Docker's config.
* **Consequences:** A broken commit that passes the tests still deploys within a day; commit-SHA tags allow pinning or rolling back with `nas-update.sh <sha>`. Updates run at 05:00, an hour before scheduled scrapes; a command interrupted by an update anyway runs again when the new container starts (ADR-011).

## ADR-007: Gemini on Vertex AI for Categorization, Run Locally First

* **Decision:** Categorize with Gemini through Genkit's Vertex AI plugin (`gemini-4-hydrogen` by default, overridable with `CATEGORIZER_MODEL`), into a fixed category list with free-text subcategories. Run it from the dev PC on demand before automating.
* **Rationale:** Gemini is Genkit's native model path (`generate()` with Zod output, one-line model switches for evals), and Vertex AI authenticates with Google credentials instead of a new API key. Paid Vertex use keeps transaction data out of model training, unlike the Gemini API free tier. Cost at ~30 transactions per scrape is cents per month for any current model, so model choice is driven by accuracy on Hebrew merchant names, to be measured with an eval set. A fixed category list keeps dashboard grouping reliable; Zod rejects anything outside it.
* **Consequences:** The Genkit 1.45 Vertex plugin does not list `gemini-4-hydrogen`; it is passed through by name and must be confirmed with a first real call. Only date, description, memo, amount and currency are sent to the model, never account or card numbers. Firestore cannot query for a missing field, so uncategorized transactions are found by reading all and filtering, which is fine at personal scale.

## ADR-008: Dashboard Access by Pre-Created Accounts with a Role Claim

* **Decision:** The dashboard (React + Vite SPA on Firebase Hosting) signs in with Google only. Allowed users' Auth accounts are created ahead of time by an admin (from the Admin tab through admin-only Functions; `firebase auth:import` for a first admin), with a `role` custom claim: `admin` or `viewer`. One Identity Platform blocking function (`functions/`, me-west1), `refuseSignUp` (`beforeUserCreated`), refuses every account a sign-in would create. Suspending a user is Auth's built-in Disable switch, which Firebase enforces itself; a sign-in check for the role was dropped as redundant, since an account without a role sees nothing anyway (security rules). On first use, Google sign-in attaches to the pre-created account with the same email (account linking by email). Browsers never write Firestore; every change goes through Cloud Functions that require `admin`. Reads go through Functions too, except collections opened by a security rule that checks the claim (`commands` and `system_events` for admins; `transactions` and `accounts` for admins and viewers).
* **Rationale:** Only specific people may sign in, without a growing list of unused accounts from strangers. The Auth user list is the single source of truth: no separate allowlist to keep in step with the claim, and "has signed in" comes from Auth's own `lastSignInTime`. The role travels in the ID token, so rules check it without extra reads. Writes through Functions keep multi-step changes validated and tested on the server. An earlier version kept the allowlist in a Firestore `allowed_users` collection; it was dropped once linking to pre-created accounts was confirmed.
* **Consequences:** Firebase Auth must be upgraded to Identity Platform (free at this scale, not reversible). A sign-in check does not end a running session: deleting or disabling an account ends its open session within an hour, when the ID token can no longer refresh. Functions deploy from their own folder and cannot import the `shared` workspace package; shared code will need bundling once they use it.

## ADR-009: Merchant Rules with AI Suggestions and a Review Inbox (planned, not built)

* **Decision:** Categorization checks `merchant_rules` before the model (normalized description; `exact`, then `contains` with the longest pattern winning, then `regex`). For a transaction no rule matches, the model returns the category and may suggest creating or widening a rule. Suggestions and low-confidence categories go to a `review_items` inbox in the dashboard, where an admin approves, edits or rejects them. Approved rules apply to new transactions only; existing classifications are never rewritten. A later read-only "evaluate" report compares the current rules with stored classifications to tune rules. The transaction field `ai` becomes `classification` with `source` (`rule` | `ai`), plus `ruleId` for rules or `confidence` and `model` for AI.
* **Rationale:** Rules make repeat merchants free and consistent, while every rule change stays under human control. One inbox for every decision keeps the review flow in one place and lets new kinds (scrape failures, price changes) join later.

## ADR-010: Bank Logins Managed from the Admin Tab, by a Dedicated Service Account

* **Decision:** Admins add, update and remove the scraper's bank and card logins in the dashboard's Admin tab. Four admin-only callable Functions read `BANK_CREDENTIALS`, change the account list, save it as a new secret version and destroy the older versions. The account list carries the name, company and a masked login (last 3 characters of the first non-secret field), never a password. A fifth function, `revealBankLogin`, returns one account's full login when an admin clicks Show; the dashboard hides it again after 30 seconds, and each reveal is logged with the caller's uid. Logs never contain credential values. These Functions run as a dedicated service account, `bank-accounts-fn`, with Secret Accessor and Secret Version Manager on that secret only. The form offers every israeli-bank-scrapers company except One Zero (needs an SMS code at login); the list is copied into `functions/src/bank-accounts/api.ts`, and a test in `scraper-service` fails when it drifts from the library. Account names are fixed (`[a-z0-9_]{2,40}`), and the last account cannot be removed.
* **Rationale:** Editing JSON in the Secret Manager console was error-prone. Showing a stored login was the user's choice, to check what the scraper uses; fetching one account on demand keeps passwords out of the list response and leaves a log entry per reveal. Granting the secret to the default compute service account would have exposed every password to everything that runs as it, including Cloud Build; a dedicated account keeps access to the scraper and these five functions. Destroying old versions keeps a replaced password from staying readable in the secret's history. Account names are part of Firestore document ids, so renaming would orphan an account's data; an empty list would make every scrape fail.
* **Consequences:** Anyone with an admin session (or a script running in the dashboard page) can read the bank passwords. No rollback to a previous version of the secret. A new login is tested only by the next scrape on the NAS (ADR-005), whose result appears in the account's row. Two admins saving at the same moment could lose one change (no lock); acceptable with one admin. `invertSign` is not in the form; existing entries keep it.

## ADR-011: Scrapes Run from a Firestore Command Queue; Image Updates Stay on the NAS Cron

* **Decision:** Every scrape the cloud starts is a document in Firestore `commands`: Scrape now and Scrape all from the Admin tab (admin-only `requestScrape`), and the schedule (`scheduledScrape`, Cloud Scheduler at 06:00 Israel time, daily on days 1–5 of the month and then every 3 days, replacing the NAS scrape cron). The scraper container keeps a Firestore listener on pending commands, claims each in a transaction, runs one at a time (shared lock with the cron's HTTP endpoint), and writes the outcome; admins' browsers follow progress through a read rule. An account scraped successfully within 15 minutes is not scraped again ("Already updated at …"); retrying an account whose last scrape failed asks for confirmation first. Manual commands expire after 10 minutes unstarted; scheduled ones wait for the NAS. Commands left running by a stopped container are requeued at the next start. Image updates are not part of this: `nas-update.sh` on the NAS host's cron keeps pulling and swapping the container daily, with rollback.
* **Rationale:** The NAS is behind NAT and accepts no inbound connections, so it has to listen. Firestore alone gives the wake-up (listener), persistence while the NAS is off, and the status the dashboard shows; Pub/Sub in front of it was considered and rejected as a second system with a double write (document, then message) for one consumer and a few commands a week. A container that updates itself would need the Docker socket (root on the NAS); exiting on a new build and letting a host loop update it was considered and rejected as more moving parts than the daily cron for no practical gain. The freshness rule and the retry confirmation avoid needless or risky bank logins (banks lock accounts after repeated failed logins).
* **Consequences:** Scrapes depend on the container's listener being alive: it reconnects by itself, and the process exits on a fatal listener error so Docker restarts it; the 5-day warning in the Admin tab covers the rest. The dashboard now reads Firestore directly for the first time (the Firestore web SDK roughly doubled the bundle). The schedule is `1-5,8-31/3` (days 1–5 daily for the charges that land early in the month, then 8, 11, …, 29), so the longest gap is 3 days.
