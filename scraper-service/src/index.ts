import express from 'express';
import { getLastSuccessAtIso, persistScrapedAccounts, recordScrapeSuccess } from './firestore.js';
import { readScrapeWindowConfig, resolveStartDate } from './scrape-window.js';
import { scrapeAccount } from './scraper.js';
import { loadAccountConfigs } from './secrets.js';

// Read at startup so a bad value stops the deploy instead of failing every run.
const scrapeWindow = readScrapeWindowConfig(process.env);

const app = express();

// No request parameters: each account's range comes from its own last successful run,
// so scheduled and manual triggers behave identically.
app.post('/run-scrape', async (_req, res) => {
  const results: Record<string, unknown> = {};

  try {
    const configs = await loadAccountConfigs();

    // Run sequentially to keep Chromium memory usage predictable inside Cloud Run.
    for (const config of configs) {
      try {
        const startedAt = new Date();
        const startDate = resolveStartDate(
          await getLastSuccessAtIso(config.id),
          startedAt,
          scrapeWindow
        );
        const accounts = await scrapeAccount(config, startDate);
        const summary = await persistScrapedAccounts({
          configId: config.id,
          companyId: config.companyId,
          invertSign: config.invertSign,
          startDate,
          accounts
        });
        await recordScrapeSuccess({ configId: config.id, startedAt, startDate });
        results[config.id] = { status: 'ok', startDate: startDate.toISOString(), ...summary };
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
