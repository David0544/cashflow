import type { ScrapeConfigResult } from '@finance-lab/shared';
import type { AccountScraperConfig } from './config.js';
import type { PersistSummary } from './firestore.js';
import { ScrapeWindowConfig, resolveStartDate } from './scrape-window.js';
import type { ScrapedAccount } from './scraper.js';

// I/O is injected so the run loop can be tested without Firestore, Secret Manager or Chromium.
export interface RunScrapeDeps {
  loadAccountConfigs(): Promise<AccountScraperConfig[]>;
  getLastSuccessAtIso(configId: string): Promise<string | undefined>;
  scrapeAccount(config: AccountScraperConfig, startDate: Date): Promise<ScrapedAccount[]>;
  persistScrapedAccounts(params: {
    configId: string;
    companyId: string;
    invertSign?: boolean;
    startDate: Date;
    accounts: ScrapedAccount[];
  }): Promise<PersistSummary>;
  recordScrapeSuccess(params: { configId: string; startedAt: Date; startDate: Date }): Promise<void>;
  scrapeWindow: ScrapeWindowConfig;
  now(): Date;
}

// Same shape as stored in scrape events, so a run's results go to system_events as-is.
export type ConfigRunResult = ScrapeConfigResult;

// Configs run sequentially to keep Chromium memory predictable, and one failing config
// never stops the rest. Its scrape state is left alone so the next run covers the gap.
export async function runScrape(deps: RunScrapeDeps): Promise<Record<string, ConfigRunResult>> {
  const configs = await deps.loadAccountConfigs();
  const results: Record<string, ConfigRunResult> = {};

  for (const config of configs) {
    try {
      const startedAt = deps.now();
      const startDate = resolveStartDate(
        await deps.getLastSuccessAtIso(config.id),
        startedAt,
        deps.scrapeWindow
      );
      const accounts = await deps.scrapeAccount(config, startDate);
      const summary = await deps.persistScrapedAccounts({
        configId: config.id,
        companyId: config.companyId,
        invertSign: config.invertSign,
        startDate,
        accounts
      });
      await deps.recordScrapeSuccess({ configId: config.id, startedAt, startDate });
      results[config.id] = { status: 'ok', startDate: startDate.toISOString(), ...summary };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Failed scraping ${config.id}:`, message);
      results[config.id] = { status: 'error', message };
    }
  }

  return results;
}
