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