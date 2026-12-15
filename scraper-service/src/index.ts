import express from 'express';
import { persistScrapedAccounts } from './firestore.js';
import { scrapeAccount } from './scraper.js';
import { loadAccountConfigs } from './secrets.js';

const app = express();
app.use(express.json());

app.post('/run-scrape', async (_req, res) => {
  const projectId = process.env.GOOGLE_CLOUD_PROJECT || process.env.GCLOUD_PROJECT;
  if (!projectId) {
    res.status(500).json({ error: 'Missing GOOGLE_CLOUD_PROJECT environment variable' });
    return;
  }

  const results: Record<string, unknown> = {};

  try {
    const configs = await loadAccountConfigs(projectId);

    // Run sequentially to keep Chromium memory usage predictable inside Cloud Run.
    for (const config of configs) {
      try {
        const accounts = await scrapeAccount(config);
        const summary = await persistScrapedAccounts({
          configId: config.id,
          companyId: config.companyId,
          invertSign: config.invertSign,
          accounts
        });
        results[config.id] = { status: 'ok', ...summary };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`Failed scraping ${config.id}:`, message);
        results[config.id] = { status: 'error', message };
      }
    }

    res.status(200).json({ results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Scraper endpoint error:', message);
    res.status(500).json({ error: message });
  }
});

const port = Number(process.env.PORT) || 8080;
app.listen(port, () => {
  console.log(`Scraper service listening on port ${port}`);
});
