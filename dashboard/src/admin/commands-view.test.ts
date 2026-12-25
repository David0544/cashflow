import { describe, expect, it } from 'vitest';
import type { ScrapeCommand, TrustCommand } from '../../../functions/src/commands/api.js';
import {
  activeCommandFor,
  describeLatestScrape,
  describeProgress,
  describeRequestOutcome,
  describeTrust,
  describeTrustRequestOutcome,
  initialScrapeForm,
  isOverdue,
  latestTrustFor,
  needsDeviceTrust,
  retryWarning,
  scrapeFormProblem,
  scrapeRequest,
  startDateBounds,
  trustAccounts,
  type ScrapeForm
} from './commands-view.js';
import { he } from '../i18n/he.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');

function command(id: string, overrides: Partial<ScrapeCommand> = {}): ScrapeCommand {
  return {
    id,
    type: 'scrape',
    accountIds: ['max_card'],
    source: 'manual',
    requestedBy: 'uid',
    requestedAtIso: '2026-12-21T09:58:00.000Z',
    status: 'pending',
    startedAtIso: null,
    finishedAtIso: null,
    results: null,
    skipFreshWithinMs: 900_000,
    expiresAtIso: '2026-12-21T10:08:00.000Z',
    skipped: null,
    error: null,
    ...overrides
  };
}

describe('activeCommandFor', () => {
  const commands = [
    command('done', { status: 'done' }),
    command('mine', { status: 'running' }),
    command('all', { accountIds: null, expiresAtIso: null })
  ];

  it('finds the newest active command covering the account', () => {
    expect(activeCommandFor(commands, 'max_card')?.id).toBe('mine');
    expect(activeCommandFor(commands, 'other')?.id).toBe('all');
  });

  it('for the Scrape all row, follows only commands for all accounts', () => {
    expect(activeCommandFor(commands, null)?.id).toBe('all');
    expect(activeCommandFor([command('x')], null)).toBeUndefined();
  });
});

describe('describeProgress / isOverdue', () => {
  it('says waiting, running, or that the scraper did not respond', () => {
    expect(describeProgress(command('a'), NOW)).toBe('Waiting for the scraper…');
    expect(describeProgress(command('a', { status: 'running' }), NOW)).toBe('Scraping…');
    const late = command('a', { expiresAtIso: '2026-12-21T09:59:00.000Z' });
    expect(isOverdue(late, NOW)).toBe(true);
    expect(describeProgress(late, NOW)).toBe("The scraper didn't respond");
  });
});

describe('describeRequestOutcome', () => {
  it('explains fresh and busy, and stays quiet when queued', () => {
    expect(describeRequestOutcome({ outcome: 'fresh', lastSuccessAtIso: '2026-12-21T09:50:00.000Z' })).toMatch(
      /^Already updated at /
    );
    expect(describeRequestOutcome({ outcome: 'busy', commandId: 'c' })).toBe('Already waiting or running');
    expect(describeRequestOutcome({ outcome: 'queued', commandId: 'c' })).toBeUndefined();
  });
});

const FAILED = { atIso: '2026-12-21T09:00:00.000Z', result: { status: 'error' as const, message: 'invalid password' } };

describe('retryWarning', () => {
  it('warns only when the last scrape failed', () => {
    expect(retryWarning(FAILED)).toContain('"invalid password"');
    expect(retryWarning(undefined)).toBeUndefined();
  });
});

describe('the Scrape… form', () => {
  // A local time, as the browser's date input works in local days.
  const now = new Date(2026, 11, 21, 12);
  const form = (overrides: Partial<ScrapeForm> = {}): ScrapeForm => ({ accountIds: ['a'], from: 'last', startDate: '', ...overrides });

  it('opens with every account ticked except those whose last scrape failed', () => {
    expect(initialScrapeForm([{ id: 'a' }, { id: 'b', lastScrape: FAILED }, { id: 'c' }])).toEqual({
      accountIds: ['a', 'c'],
      from: 'last',
      startDate: ''
    });
  });

  it('offers start dates from a year back up to today', () => {
    expect(startDateBounds(now)).toEqual({ min: '2025-12-21', max: '2026-12-21' });
  });

  it('needs an account, and with From date a date in range', () => {
    expect(scrapeFormProblem(form(), now)).toBeUndefined();
    expect(scrapeFormProblem(form({ accountIds: [] }), now)).toBe('Tick at least one account.');
    expect(scrapeFormProblem(form({ from: 'date' }), now)).toBe('Pick the start date.');
    expect(scrapeFormProblem(form({ from: 'date', startDate: '2026-12-22' }), now)).toMatch(/^Pick a start date from/);
    expect(scrapeFormProblem(form({ from: 'date', startDate: '2026-11-01' }), now)).toBeUndefined();
  });

  it('names the accounts only when not all are ticked, in table order, and the date only when chosen', () => {
    expect(scrapeRequest(form({ accountIds: ['b', 'a'] }), ['a', 'b'])).toEqual({});
    expect(scrapeRequest(form({ accountIds: ['c', 'a'] }), ['a', 'b', 'c'])).toEqual({ accountIds: ['a', 'c'] });
    expect(scrapeRequest(form({ from: 'date', startDate: '2026-11-01' }), ['a', 'b'])).toEqual({
      accountIds: ['a'],
      startDate: '2026-11-01'
    });
  });
});

describe('trustAccounts', () => {
  it('keeps the accounts whose bank needs a device trust', () => {
    const accounts = [
      { id: 'poalim', companyId: 'hapoalim' },
      { id: 'max_card', companyId: 'max' }
    ];
    expect(trustAccounts(accounts).map((account) => account.id)).toEqual(['poalim']);
  });
});

describe('describeLatestScrape', () => {
  const ok = { status: 'ok' as const, startDate: '', accountsUpdated: 1, transactionsUpserted: 2, transactionsSkipped: 0, stalePendingRemoved: 0 };

  it('names what each account of the newest scrape ended as', () => {
    const done = command('all', {
      accountIds: null,
      status: 'done',
      finishedAtIso: '2026-12-21T10:02:00.000Z',
      results: { a: ok, b: { status: 'error', message: 'x' } },
      skipped: ['c']
    });
    expect(describeLatestScrape([done, command('older')], NOW)).toMatch(
      /^Scrape of all accounts at .*: a scraped; b failed \(see its row\); c already up to date$/
    );
  });

  it('follows a scrape of some accounts while it waits and runs, with its start date', () => {
    const waiting = command('s1', { accountIds: ['cal', 'leumi'], startDateIso: '2026-07-01T00:00:00.000Z' });
    expect(describeLatestScrape([waiting], NOW)).toMatch(/^Scrape of cal, leumi from 01\/07\/2026 at .*: Waiting for the scraper…$/);
    expect(describeLatestScrape([{ ...waiting, status: 'running' }], NOW)).toMatch(/: Scraping…$/);
  });

  it('says when every account was skipped, and names the schedule', () => {
    const skipped = command('s1', { accountIds: ['cal'], status: 'done', results: {}, skipped: ['cal'] });
    expect(describeLatestScrape([skipped], NOW)).toMatch(/: cal already up to date$/);
    expect(describeLatestScrape([command('s2', { accountIds: null, source: 'schedule', status: 'expired' })], NOW)).toMatch(
      /^Scheduled scrape at .*: the scraper didn't respond in time$/
    );
  });

  it('speaks Hebrew with the Hebrew messages', () => {
    const waiting = command('s1', { accountIds: ['cal', 'leumi'], startDateIso: '2026-07-01T00:00:00.000Z' });
    expect(describeLatestScrape([waiting], NOW, he.settings)).toMatch(/^משיכת תנועות מ-cal, leumi החל מ-\u206601\/07\/2026\u2069 ב-.*: ממתין ל-Scraper…$/);
    const skipped = command('s2', { accountIds: ['cal'], status: 'done', results: {}, skipped: ['cal'] });
    expect(describeLatestScrape([skipped], NOW, he.settings)).toMatch(/: cal כבר מעודכנים$/);
  });

  it('is undefined when there is no scrape', () => {
    expect(describeLatestScrape([], NOW)).toBeUndefined();
    expect(describeLatestScrape(undefined, NOW)).toBeUndefined();
  });
});

function trust(id: string, overrides: Partial<TrustCommand> = {}): TrustCommand {
  return {
    id,
    type: 'trust',
    accountIds: ['poalim'],
    source: 'manual',
    requestedBy: 'uid',
    requestedAtIso: '2026-12-21T09:58:00.000Z',
    status: 'running',
    startedAtIso: '2026-12-21T09:58:10.000Z',
    finishedAtIso: null,
    expiresAtIso: '2026-12-21T10:08:00.000Z',
    step: 'logging-in',
    code: null,
    codeRefused: false,
    error: null,
    ...overrides
  };
}

describe('trust commands beside scrape commands', () => {
  it('are never taken for a scrape in progress', () => {
    const commands = [trust('t1'), command('s1', { accountIds: null, status: 'done', finishedAtIso: '2026-12-21T09:00:00.000Z', results: {} })];
    expect(activeCommandFor(commands, 'poalim')).toBeUndefined();
    expect(describeLatestScrape(commands, NOW)).toContain('Scrape of all accounts at');
  });

  it('are found as the newest trust of the account', () => {
    const commands = [command('s1', { accountIds: ['poalim'] }), trust('t2'), trust('t1', { status: 'done' })];
    expect(latestTrustFor(commands, 'poalim')?.id).toBe('t2');
    expect(latestTrustFor(commands, 'max_card')).toBeUndefined();
  });
});

describe('needsDeviceTrust', () => {
  it('is true for banks that send SMS codes to unknown devices', () => {
    expect(needsDeviceTrust('hapoalim')).toBe(true);
    expect(needsDeviceTrust('max')).toBe(false);
  });
});

describe('describeTrust', () => {
  it('shows only the button before any trust', () => {
    expect(describeTrust(undefined, NOW)).toEqual({ kind: 'idle' });
  });

  it('follows the trust while it waits and runs', () => {
    expect(describeTrust(trust('t', { status: 'pending', step: null }), NOW)).toEqual({ kind: 'progress', text: 'Waiting for the scraper…' });
    expect(describeTrust(trust('t'), NOW)).toEqual({ kind: 'progress', text: 'Logging in to the bank…' });
    expect(describeTrust(trust('t', { step: 'checking-code' }), NOW)).toEqual({ kind: 'progress', text: 'Checking the code…' });
  });

  it('asks for the code, and for a new one after the bank refused one', () => {
    expect(describeTrust(trust('t', { step: 'waiting-for-code' }), NOW)).toEqual({ kind: 'code', text: 'Enter the SMS code from the bank' });
    expect(describeTrust(trust('t', { step: 'waiting-for-code', codeRefused: true }), NOW)).toEqual({
      kind: 'code',
      text: 'The bank refused that code. Enter the new SMS code'
    });
  });

  it('offers the button again with the outcome once it ends, or when the scraper is off', () => {
    expect(describeTrust(trust('t', { status: 'done', step: null, finishedAtIso: '2026-12-21T09:59:00.000Z' }), NOW)).toMatchObject({
      kind: 'idle',
      text: expect.stringContaining('Trusted at')
    });
    expect(describeTrust(trust('t', { status: 'failed', step: null, error: 'No SMS code was entered within 5 minutes' }), NOW)).toEqual({
      kind: 'idle',
      text: 'Trust failed: No SMS code was entered within 5 minutes'
    });
    expect(describeTrust(trust('t', { status: 'pending', step: null, expiresAtIso: '2026-12-21T09:59:00.000Z' }), NOW)).toEqual({
      kind: 'idle',
      text: "The scraper didn't respond"
    });
  });
});

describe('describeTrustRequestOutcome', () => {
  it('says when a trust is already in progress, and nothing when queued', () => {
    expect(describeTrustRequestOutcome({ outcome: 'busy', commandId: 't' })).toBe('A device trust is already in progress');
    expect(describeTrustRequestOutcome({ outcome: 'queued', commandId: 't' })).toBeUndefined();
  });
});
