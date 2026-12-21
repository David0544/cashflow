import { describe, expect, it } from 'vitest';
import type { ScrapeCommand } from '../../../functions/src/commands/api.js';
import {
  activeCommandFor,
  anyFinished,
  describeLastScrapeAll,
  describeProgress,
  describeRequestOutcome,
  isOverdue,
  retryWarning
} from './commands-view.js';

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
  it('says waiting, running, or that the NAS did not respond', () => {
    expect(describeProgress(command('a'), NOW)).toBe('Waiting for the NAS…');
    expect(describeProgress(command('a', { status: 'running' }), NOW)).toBe('Scraping…');
    const late = command('a', { expiresAtIso: '2026-12-21T09:59:00.000Z' });
    expect(isOverdue(late, NOW)).toBe(true);
    expect(describeProgress(late, NOW)).toBe("The NAS didn't respond");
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

describe('retryWarning', () => {
  it('warns only when the last scrape failed', () => {
    const failed = { atIso: '2026-12-21T09:00:00.000Z', result: { status: 'error' as const, message: 'invalid password' } };
    expect(retryWarning('max_card', failed)).toContain('"invalid password"');
    expect(retryWarning('max_card', undefined)).toBeUndefined();
  });
});

describe('anyFinished', () => {
  it('detects an active command that finished', () => {
    const before = [command('a', { status: 'running' })];
    expect(anyFinished(before, [command('a', { status: 'done' })])).toBe(true);
    expect(anyFinished(before, [command('a', { status: 'running' })])).toBe(false);
    expect(anyFinished([], [command('a', { status: 'done' })])).toBe(false);
  });
});

describe('describeLastScrapeAll', () => {
  it('summarizes the newest finished Scrape all', () => {
    const all = command('all', {
      accountIds: null,
      status: 'done',
      finishedAtIso: '2026-12-21T10:02:00.000Z',
      results: {
        a: { status: 'ok', startDate: '', accountsUpdated: 1, transactionsUpserted: 2, transactionsSkipped: 0, stalePendingRemoved: 0 },
        b: { status: 'error', message: 'x' }
      },
      skipped: ['c']
    });
    expect(describeLastScrapeAll([all])).toMatch(/: 1 scraped, 1 failed, 1 already up to date$/);
  });

  it('is undefined while running or when there is none', () => {
    expect(describeLastScrapeAll([command('all', { accountIds: null, status: 'running' })])).toBeUndefined();
    expect(describeLastScrapeAll([command('one', { status: 'done' })])).toBeUndefined();
  });
});
