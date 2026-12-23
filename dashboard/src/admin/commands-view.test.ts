import { describe, expect, it } from 'vitest';
import type { ScrapeCommand, TrustCommand } from '../../../functions/src/commands/api.js';
import {
  activeCommandFor,
  describeLastScrapeAll,
  describeProgress,
  describeRequestOutcome,
  describeTrust,
  describeTrustRequestOutcome,
  isOverdue,
  latestTrustFor,
  needsDeviceTrust,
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
    expect(describeLastScrapeAll(commands)).toContain('Scrape all at');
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
    expect(describeTrust(trust('t', { status: 'pending', step: null }), NOW)).toEqual({ kind: 'progress', text: 'Waiting for the NAS…' });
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

  it('offers the button again with the outcome once it ends, or when the NAS is off', () => {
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
      text: "The NAS didn't respond"
    });
  });
});

describe('describeTrustRequestOutcome', () => {
  it('says when a trust is already in progress, and nothing when queued', () => {
    expect(describeTrustRequestOutcome({ outcome: 'busy', commandId: 't' })).toBe('A device trust is already in progress');
    expect(describeTrustRequestOutcome({ outcome: 'queued', commandId: 't' })).toBeUndefined();
  });
});
