import type { ScrapeConfigResult } from '@finance-lab/shared';
import type { AccountScraperConfig } from './config.js';
import type { PersistSummary } from './firestore.js';
import { ScrapeWindowConfig, chooseStartDate } from './scrape-window.js';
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
  /**
   * Called once, before the first account that is not skipped as fresh, with the number of
   * accounts the run means to scrape. Not called when every account is skipped.
   */
  onScrapeStart?(plannedAccounts: number): Promise<void>;
}

// Same shape as stored in scrape events, so a run's results go to system_events as-is.
export type ConfigRunResult = ScrapeConfigResult;

/** Which accounts a run covers. The default, `{}`, is every account, none skipped. */
export interface ScrapeSelection {
  /** Config ids to scrape; null or absent means all. */
  accountIds?: string[] | null;
  /**
   * Skip an account whose last successful scrape started less than this long ago, so a
   * repeated request does not log in to the bank again for data that is already fresh.
   */
  skipFreshWithinMs?: number;
  /** The first day the admin chose to scrape from; absent: from each account's last success. */
  startDate?: Date;
}

export interface RunScrapeOutcome {
  results: Record<string, ConfigRunResult>;
  /** Accounts left out as fresh (see ScrapeSelection.skipFreshWithinMs). */
  skipped: string[];
}

// Configs run sequentially to keep Chromium memory predictable, and one failing config
// never stops the rest. Its scrape state is left alone so the next run covers the gap.
export async function runScrape(deps: RunScrapeDeps, selection: ScrapeSelection = {}): Promise<RunScrapeOutcome> {
  const configs = await deps.loadAccountConfigs();
  const results: Record<string, ConfigRunResult> = {};
  const skipped: string[] = [];

  const wanted = selection.accountIds ?? null;
  const planned = configs.filter((config) => !wanted || wanted.includes(config.id));
  let started = false;
  for (const id of wanted ?? []) {
    if (!configs.some((config) => config.id === id)) {
      results[id] = { status: 'error', message: `No account named ${id}` };
    }
  }

  for (const config of planned) {
    try {
      const startedAt = deps.now();
      const lastSuccessAtIso = await deps.getLastSuccessAtIso(config.id);
      if (
        selection.skipFreshWithinMs !== undefined &&
        lastSuccessAtIso &&
        startedAt.getTime() - Date.parse(lastSuccessAtIso) < selection.skipFreshWithinMs
      ) {
        skipped.push(config.id);
        continue;
      }
      if (!started) {
        started = true;
        await deps.onScrapeStart?.(planned.length);
      }
      const { startDate, recordSuccess } = chooseStartDate(selection.startDate, lastSuccessAtIso, startedAt, deps.scrapeWindow);
      const accounts = await deps.scrapeAccount(config, startDate);
      const summary = await deps.persistScrapedAccounts({
        configId: config.id,
        companyId: config.companyId,
        invertSign: config.invertSign,
        startDate,
        accounts
      });
      if (recordSuccess) {
        await deps.recordScrapeSuccess({ configId: config.id, startedAt, startDate });
      }
      results[config.id] = { status: 'ok', startDate: startDate.toISOString(), ...summary };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`Failed scraping ${config.id}:`, message);
      results[config.id] = { status: 'error', message };
    }
  }

  return { results, skipped };
}
