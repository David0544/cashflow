# Architectural Decisions

## ADR-001: Single GCP/Firebase Project with Separate Cloud Run Scraper Service

* **Decision:** Host the bank scraper as a dedicated Cloud Run service inside the existing GCP/Firebase project rather than in a separate GCP project or a standard Cloud Function.
* **Rationale:** Keeps IAM, Firestore, and Secret Manager wiring simple for a personal learning project while isolating Puppeteer/Chromium memory (`2Gi`) and runtime settings from other services.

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
* **Consequences:** The NAS authenticates with a JSON key for the least-privilege runtime service account. The service has no in-app auth and is published only on `127.0.0.1`. Cloud services cannot call the NAS, so a dashboard-triggered scrape needs a pull-based mechanism (e.g. a Firestore request document the NAS polls). See `docs/DEPLOYMENT.md`.
## ADR-006: NAS Pulls `latest` on a Schedule for Continuous Deployment

* **Decision:** Cloud Build runs typecheck and tests, then pushes each passing build as `:<commit-sha>` and `:latest`. A daily NAS cron job (`nas-update.sh`) pulls `:latest` and recreates the container only when the image changed, rolling back to the previous image if the new one does not start.
* **Rationale:** The cloud cannot reach the NAS, so deployment has to be pull-based. A small script was chosen over Watchtower to avoid a third-party container with full Docker access and a registry key stored permanently in Docker's config.
* **Consequences:** A broken commit that passes the tests still deploys within a day; commit-SHA tags allow pinning or rolling back with `nas-update.sh <sha>`. Updates run at 05:00, an hour before scrapes, so they do not interrupt a run.

## ADR-007: Gemini on Vertex AI for Categorization, Run Locally First

* **Decision:** Categorize with Gemini through Genkit's Vertex AI plugin (`gemini-4-hydrogen` by default, overridable with `CATEGORIZER_MODEL`), into a fixed category list with free-text subcategories. Run it from the dev PC on demand before automating.
* **Rationale:** Gemini is Genkit's native model path (`generate()` with Zod output, one-line model switches for evals), and Vertex AI authenticates with Google credentials instead of a new API key. Paid Vertex use keeps transaction data out of model training, unlike the Gemini API free tier. Cost at ~30 transactions per scrape is cents per month for any current model, so model choice is driven by accuracy on Hebrew merchant names, to be measured with an eval set. A fixed category list keeps dashboard grouping reliable; Zod rejects anything outside it.
* **Consequences:** The Genkit 1.45 Vertex plugin does not list `gemini-4-hydrogen`; it is passed through by name and must be confirmed with a first real call. Only date, description, memo, amount and currency are sent to the model, never account or card numbers. Firestore cannot query for a missing field, so uncategorized transactions are found by reading all and filtering, which is fine at personal scale.
