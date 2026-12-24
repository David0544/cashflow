import { describe, expect, it, vi } from 'vitest';
import type { AccountScraperConfig } from './config.js';
import type { PersistSummary } from './firestore.js';
import { RunScrapeDeps, runScrape } from './run-scrape.js';
import { DEFAULT_SCRAPE_WINDOW } from './scrape-window.js';

const NOW = new Date('2026-12-16T06:00:00.000Z');
const SUMMARY: PersistSummary = {
  accountsUpdated: 1,
  transactionsUpserted: 3,
  transactionsSkipped: 0,
  stalePendingRemoved: 0
};

function config(id: string, invertSign?: boolean): AccountScraperConfig {
  return {
    id,
    companyId: 'max',
    ...(invertSign !== undefined && { invertSign }),
    credentials: { username: 'u', password: 'p' }
  } as AccountScraperConfig;
}

function deps(overrides: Partial<RunScrapeDeps> = {}): RunScrapeDeps {
  return {
    loadAccountConfigs: vi.fn(async () => [config('leumi_main'), config('max_card', true)]),
    getLastSuccessAtIso: vi.fn(async () => undefined),
    scrapeAccount: vi.fn(async () => []),
    persistScrapedAccounts: vi.fn(async () => SUMMARY),
    recordScrapeSuccess: vi.fn(async () => {}),
    scrapeWindow: DEFAULT_SCRAPE_WINDOW,
    now: () => NOW,
    ...overrides
  };
}

describe('runScrape', () => {
  it('scrapes every config and records success with the run start time', async () => {
    const d = deps();

    const { results } = await runScrape(d);

    expect(Object.keys(results)).toEqual(['leumi_main', 'max_card']);
    expect(results.leumi_main).toEqual({
      status: 'ok',
      startDate: '2026-10-17T06:00:00.000Z',
      ...SUMMARY
    });
    expect(d.recordScrapeSuccess).toHaveBeenCalledWith({
      configId: 'max_card',
      startedAt: NOW,
      startDate: new Date('2026-10-17T06:00:00.000Z')
    });
  });

  it("starts each config from its own last success minus the overlap", async () => {
    const lastSuccess: Record<string, string> = { leumi_main: '2026-12-13T06:00:00.000Z' };
    const d = deps({ getLastSuccessAtIso: vi.fn(async (id: string) => lastSuccess[id]) });

    const { results } = await runScrape(d);

    expect(d.scrapeAccount).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'leumi_main' }),
      new Date('2026-12-06T06:00:00.000Z')
    );
    expect(results.max_card).toMatchObject({ startDate: '2026-10-17T06:00:00.000Z' });
  });

  it('starts from a chosen date, and records success only when it reaches back past the usual start', async () => {
    const d = deps({ getLastSuccessAtIso: vi.fn(async (id: string) => (id === 'leumi_main' ? '2026-12-13T06:00:00.000Z' : undefined)) });

    const { results } = await runScrape(d, { startDate: new Date('2026-12-01T00:00:00.000Z') });

    expect(results.leumi_main).toMatchObject({ status: 'ok', startDate: '2026-12-01T00:00:00.000Z' });
    expect(results.max_card).toMatchObject({ status: 'ok', startDate: '2026-12-01T00:00:00.000Z' });
    // max_card was never scraped, so its usual start is 60 days back: Dec 1 leaves a gap.
    expect(d.recordScrapeSuccess).toHaveBeenCalledTimes(1);
    expect(d.recordScrapeSuccess).toHaveBeenCalledWith(expect.objectContaining({ configId: 'leumi_main' }));
  });

  it('passes config settings through to persistence', async () => {
    const d = deps();

    await runScrape(d);

    expect(d.persistScrapedAccounts).toHaveBeenCalledWith(
      expect.objectContaining({ configId: 'max_card', companyId: 'max', invertSign: true })
    );
  });

  it('keeps going after a failed config and does not record its success', async () => {
    const d = deps({
      scrapeAccount: vi.fn(async (c: AccountScraperConfig) => {
        if (c.id === 'leumi_main') {
          throw new Error('Scrape failed for leumi_main (leumi): INVALID_PASSWORD - ');
        }
        return [];
      })
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { results } = await runScrape(d);

    expect(results.leumi_main).toEqual({
      status: 'error',
      message: 'Scrape failed for leumi_main (leumi): INVALID_PASSWORD - '
    });
    expect(results.max_card).toMatchObject({ status: 'ok' });
    expect(d.recordScrapeSuccess).toHaveBeenCalledTimes(1);
    expect(d.recordScrapeSuccess).toHaveBeenCalledWith(
      expect.objectContaining({ configId: 'max_card' })
    );
  });

  it('does not record success when persisting fails', async () => {
    const d = deps({
      loadAccountConfigs: vi.fn(async () => [config('leumi_main')]),
      persistScrapedAccounts: vi.fn(async () => {
        throw new Error('Firestore unavailable');
      })
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const { results } = await runScrape(d);

    expect(results.leumi_main).toEqual({ status: 'error', message: 'Firestore unavailable' });
    expect(d.recordScrapeSuccess).not.toHaveBeenCalled();
  });

  it('fails the whole run when configs cannot be loaded', async () => {
    const d = deps({
      loadAccountConfigs: vi.fn(async () => {
        throw new Error('Secret BANK_CREDENTIALS payload is empty');
      })
    });

    await expect(runScrape(d)).rejects.toThrow('payload is empty');
    expect(d.scrapeAccount).not.toHaveBeenCalled();
  });

  it('scrapes only the selected accounts and reports unknown ones', async () => {
    const d = deps();
    const { results } = await runScrape(d, { accountIds: ['max_card', 'nope'] });
    expect(Object.keys(results).sort()).toEqual(['max_card', 'nope']);
    expect(results.nope).toEqual({ status: 'error', message: 'No account named nope' });
    expect(d.scrapeAccount).toHaveBeenCalledTimes(1);
  });

  it('skips accounts scraped successfully within the freshness window', async () => {
    const lastSuccess: Record<string, string> = {
      leumi_main: '2026-12-16T05:50:00.000Z', // 10 minutes before NOW: fresh
      max_card: '2026-12-16T05:30:00.000Z' // 30 minutes before NOW: stale
    };
    const d = deps({ getLastSuccessAtIso: vi.fn(async (id: string) => lastSuccess[id]) });
    const outcome = await runScrape(d, { skipFreshWithinMs: 15 * 60_000 });
    expect(outcome.skipped).toEqual(['leumi_main']);
    expect(Object.keys(outcome.results)).toEqual(['max_card']);
  });

  it('announces the start once, before the first scraped account, with the accounts planned', async () => {
    const calls: string[] = [];
    const d = deps({
      getLastSuccessAtIso: vi.fn(async (id: string) => (id === 'leumi_main' ? '2026-12-16T05:50:00.000Z' : undefined)),
      scrapeAccount: vi.fn(async (config: AccountScraperConfig) => {
        calls.push(`scrape ${config.id}`);
        return [];
      }),
      onScrapeStart: vi.fn(async (planned: number) => {
        calls.push(`start ${planned}`);
      })
    });
    await runScrape(d, { skipFreshWithinMs: 15 * 60_000 });
    expect(calls).toEqual(['start 2', 'scrape max_card']);
  });

  it('counts only the selected accounts, and does not announce a run that skipped them all', async () => {
    const onScrapeStart = vi.fn(async () => {});
    await runScrape(deps({ onScrapeStart }), { accountIds: ['max_card'] });
    expect(onScrapeStart).toHaveBeenCalledWith(1);

    const fresh = vi.fn(async () => {});
    await runScrape(
      deps({ onScrapeStart: fresh, getLastSuccessAtIso: vi.fn(async () => '2026-12-16T05:55:00.000Z') }),
      { skipFreshWithinMs: 15 * 60_000 }
    );
    expect(fresh).not.toHaveBeenCalled();
  });
});
