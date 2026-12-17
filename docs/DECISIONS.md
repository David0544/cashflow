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