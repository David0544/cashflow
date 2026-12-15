# Architecture Overview

## High-Level Components

1. **Scraper Service (`scraper-service/`)**
   * Runs as a dedicated container service on Google Cloud Run within the same GCP/Firebase project.
   * Uses `israeli-bank-scrapers` to fetch account balances and transactions.
   * Reads credentials from Google Cloud Secret Manager and writes normalized records to Firestore.
2. **Firestore**
   * Central data store for accounts, transactions, merchant rules, and generated insights.
3. **AI & Backend Layer (Firebase Genkit)**
   * Runs structured-output flows (e.g., transaction categorization with Zod) and tool-calling agent flows for querying and analyzing financial data.
   * Supports local inspection/evals and cloud observability.
4. **Web Dashboard**
   * Displays balances, spending breakdowns, cashflow/anomalies, and an interactive agent interface, protected by Firebase Auth restricted to the owner account.

## End-to-End Flow

1. Cloud Scheduler triggers the Cloud Run scraper endpoint on a schedule.
2. Scraper fetches raw account and transaction data and upserts to Firestore using deterministic IDs and merge semantics so existing AI enrichments are preserved.
3. New or updated transactions trigger Genkit classification flows (after checking deterministic merchant rules where applicable).
4. The frontend reads classified data and insights from Firestore and queries the Genkit agent for interactive analysis.

## Key Constraints

* No demo/mock presentation layer required; optimize for clarity, inspectability, and learning.
* Bank scraping can encounter UI changes, 2FA prompts, or partial account failures; one failing account should not abort the entire run.