import type { FirestoreSystemEventDoc } from '@finance-lab/shared';
import express from 'express';
import { getLastSuccessAtIso, persistScrapedAccounts, recordScrapeSuccess, recordSystemEvent } from './firestore.js';
import { runScrape } from './run-scrape.js';
import { readScrapeWindowConfig } from './scrape-window.js';
import { scrapeAccount } from './scraper.js';
import { loadAccountConfigs } from './secrets.js';
import { containerStartEvent, readImageVersion, scrapeEvent } from './system-events.js';

// Read at startup so a bad value stops the deploy instead of failing every run.
const scrapeWindow = readScrapeWindowConfig(process.env);
const imageVersion = readImageVersion(process.env);

// The history is for the dashboard only: a failed write is logged and never fails a scrape.
async function recordEventSafely(event: FirestoreSystemEventDoc): Promise<void> {
  try {
    await recordSystemEvent(event);
  } catch (err: unknown) {
    console.error('Could not record system event:', err instanceof Error ? err.message : String(err));
  }
}

const app = express();

// No request parameters: each account's range comes from its own last successful run,
// so scheduled and manual triggers behave identically.
app.post('/run-scrape', async (_req, res) => {
  const startedAt = new Date();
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
    await recordEventSafely(scrapeEvent({ imageVersion, startedAt, finishedAt: new Date(), results }));
    res.status(200).json({ results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Scraper endpoint error:', message);
    await recordEventSafely(scrapeEvent({ imageVersion, startedAt, finishedAt: new Date(), error: message }));
    res.status(500).json({ error: message });
  }
});

const port = Number(process.env.PORT) || 8080;
app.listen(port, () => {
  // nas-update.sh waits for this exact line to decide the new container started.
  console.log(`Scraper service listening on port ${port}`);
  void recordEventSafely(containerStartEvent(imageVersion, new Date()));
});
