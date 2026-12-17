# Categorizer

Genkit flow that sorts transactions into the fixed categories in `shared/src/categories.ts`, using Gemini on Vertex AI (ADR-007). For now it runs from the dev PC; see `docs/DEPLOYMENT.md` for status.

## One-time setup

1. **Enable the Vertex AI API** in project `cashflow-517913`: Cloud Console → APIs & Services → Library → "Vertex AI API" → Enable.
2. **Install the Google Cloud CLI** (Windows installer from cloud.google.com/sdk), then sign in so local code can use your Google account:

   ```powershell
   gcloud auth application-default login
   gcloud auth application-default set-quota-project cashflow-517913
   ```

   This stores credentials in your user profile; no key file is created. Your account (project owner) can already read and write Firestore and call Vertex AI.

3. **Tell the code which project to use**, in each new terminal:

   ```powershell
   $env:GOOGLE_CLOUD_PROJECT = "cashflow-517913"
   ```

## Running

From the repo root:

```powershell
npm run categorize -w categorizer -- --dry-run --limit 10   # print answers, save nothing
npm run categorize -w categorizer                            # categorize and save everything uncategorized
npm run dev -w categorizer                                   # Genkit Dev UI
```

Options: `--limit N` (only the first N uncategorized, oldest first), `--batch-size N` (transactions per model call, default 25).

Environment:

* `CATEGORIZER_MODEL` — Gemini model ID, default `gemini-4-hydrogen`. Genkit 1.45 does not list that model; if Vertex rejects it, try `gemini-3.8-flash`.
* `CATEGORIZER_LOCATION` — Vertex AI location, default `global`.

A run only touches transactions without an `ai` field, and saves after each batch, so rerunning after a failure continues where it stopped. To recategorize a transaction, delete its `ai` field in the Firestore console.
