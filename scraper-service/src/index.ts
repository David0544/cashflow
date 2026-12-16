import express from 'express';
import { getLastSuccessAtIso, persistScrapedAccounts, recordScrapeSuccess } from './firestore.js';
import { runScrape } from './run-scrape.js';
import { readScrapeWindowConfig } from './scrape-window.js';
import { scrapeAccount } from './scraper.js';
import { loadAccountConfigs } from './secrets.js';

// Read at startup so a bad value stops the deploy instead of failing every run.
const scrapeWindow = readScrapeWindowConfig(process.env);

const app = express();

// No request parameters: each account's range comes from its own last successful run,
// so scheduled and manual triggers behave identically.
app.post('/run-scrape', async (_req, res) => {
  try {
    const results = await runScrape({
      loadAccountConfigs,
      getLastSuccessAtIso,
      scrapeAccount,
      persistScrapedAccounts,
      recordScrapeSuccess,
      scrapeWindow,
      now: () => new Date()
    });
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
