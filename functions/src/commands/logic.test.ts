import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import {
  acceptTrustCode,
  decideScrapeRequest,
  decideTrustRequest,
  newScrapeCommand,
  newTrustCommand,
  israelDate,
  parseRequestScrape,
  parseRequestTrust,
  parseSubmitTrustCode,
  type ActiveCommand
} from './logic.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');

describe('parseRequestScrape', () => {
  it('reads a list of accounts without duplicates, or nothing for all', () => {
    expect(parseRequestScrape({ accountIds: ['max_card', 'poalim', 'max_card'] })).toEqual({ accountIds: ['max_card', 'poalim'] });
    expect(parseRequestScrape({})).toEqual({ accountIds: null });
    expect(parseRequestScrape(undefined)).toEqual({ accountIds: null });
  });

  it('rejects an invalid account name, an empty list or a single name not in a list', () => {
    expect(() => parseRequestScrape({ accountIds: ['Max/1'] })).toThrow(RequestError);
    expect(() => parseRequestScrape({ accountIds: [] })).toThrow(RequestError);
    expect(() => parseRequestScrape({ accountIds: 'max_card' })).toThrow(RequestError);
  });

  it('reads a start date from a year back up to today', () => {
    expect(parseRequestScrape({ accountIds: ['max_card'], startDate: '2026-12-21' }, NOW)).toEqual({ accountIds: ['max_card'], startDate: '2026-12-21' });
    expect(parseRequestScrape({ startDate: '2025-12-21' }, NOW)).toEqual({ accountIds: null, startDate: '2025-12-21' });
  });

  it('rejects a start date that is malformed, not a real day, in the future or too old', () => {
    for (const startDate of ['21/12/2026', '2026-02-31', '2026-12-22', '2025-12-20', 20261221]) {
      expect(() => parseRequestScrape({ startDate }, NOW)).toThrow(RequestError);
    }
  });

  it("goes by Israel's date: just after midnight there it is already the next day", () => {
    const late = new Date('2026-12-21T22:30:00.000Z');
    expect(israelDate(late)).toBe('2026-12-22');
    expect(parseRequestScrape({ startDate: '2026-12-22' }, late)).toMatchObject({ startDate: '2026-12-22' });
  });
});

function active(id: string, accountIds: string[] | null, expiresAtIso: string | null = null): ActiveCommand {
  return { id, accountIds, status: 'pending', expiresAtIso };
}

describe('decideScrapeRequest', () => {
  const base = { accountIds: ['max_card'], active: [], lastSuccessAtIso: undefined, now: NOW };

  it('queues when nothing covers it and the data is not fresh', () => {
    expect(decideScrapeRequest(base)).toEqual({ outcome: 'queue' });
    expect(decideScrapeRequest({ ...base, lastSuccessAtIso: '2026-12-21T09:44:00.000Z' })).toEqual({ outcome: 'queue' });
  });

  it('answers fresh for one account scraped within 15 minutes', () => {
    expect(decideScrapeRequest({ ...base, lastSuccessAtIso: '2026-12-21T09:50:00.000Z' })).toEqual({
      outcome: 'fresh',
      lastSuccessAtIso: '2026-12-21T09:50:00.000Z'
    });
  });

  it('for several accounts, is busy behind any command sharing one, and never fresh', () => {
    const two = { ...base, accountIds: ['max_card', 'poalim'], lastSuccessAtIso: '2026-12-21T09:59:00.000Z' };
    expect(decideScrapeRequest(two)).toEqual({ outcome: 'queue' });
    expect(decideScrapeRequest({ ...two, active: [active('c1', ['poalim', 'isracard'])] })).toMatchObject({ commandId: 'c1' });
  });

  it('answers busy when a waiting or running command covers the account', () => {
    expect(decideScrapeRequest({ ...base, active: [active('c1', ['max_card'])] })).toEqual({
      outcome: 'busy',
      commandId: 'c1'
    });
    expect(decideScrapeRequest({ ...base, active: [active('all', null)] })).toMatchObject({ commandId: 'all' });
    expect(decideScrapeRequest({ ...base, active: [active('c2', ['other'])] })).toEqual({ outcome: 'queue' });
  });

  it('ignores a pending command past its deadline, but not a running one', () => {
    const expired = active('old', ['max_card'], '2026-12-21T09:50:00.000Z');
    expect(decideScrapeRequest({ ...base, active: [expired] })).toEqual({ outcome: 'queue' });
    expect(decideScrapeRequest({ ...base, active: [{ ...expired, status: 'running' }] })).toMatchObject({
      outcome: 'busy'
    });
  });

  it('queues a chosen start date however fresh the account is, but not past a busy one', () => {
    const fresh = { ...base, startDate: '2026-11-01', lastSuccessAtIso: '2026-12-21T09:50:00.000Z' };
    expect(decideScrapeRequest(fresh)).toEqual({ outcome: 'queue' });
    expect(decideScrapeRequest({ ...fresh, active: [active('c1', ['max_card'])] })).toMatchObject({ outcome: 'busy' });
  });

  it('for all accounts, is busy only behind another all, and never fresh', () => {
    const all = { ...base, accountIds: null, lastSuccessAtIso: '2026-12-21T09:59:00.000Z' };
    expect(decideScrapeRequest({ ...all, active: [active('c1', ['max_card'])] })).toEqual({ outcome: 'queue' });
    expect(decideScrapeRequest({ ...all, active: [active('all', null)] })).toMatchObject({ outcome: 'busy' });
  });
});

describe('newScrapeCommand', () => {
  it('builds a pending manual command that expires after 10 minutes', () => {
    expect(newScrapeCommand({ accountIds: ['max_card'], source: 'manual', requestedBy: 'uid', now: NOW })).toEqual({
      type: 'scrape',
      accountIds: ['max_card'],
      source: 'manual',
      requestedBy: 'uid',
      requestedAtIso: '2026-12-21T10:00:00.000Z',
      status: 'pending',
      startedAtIso: null,
      finishedAtIso: null,
      results: null,
      skipFreshWithinMs: 900_000,
      expiresAtIso: '2026-12-21T10:10:00.000Z',
      skipped: null,
      error: null
    });
  });

  it('builds a scheduled command for all accounts that never expires', () => {
    expect(newScrapeCommand({ accountIds: null, source: 'schedule', requestedBy: null, now: NOW })).toMatchObject({
      accountIds: null,
      expiresAtIso: null
    });
  });

  it('stores a chosen start date as its midnight UTC and turns off the freshness skip', () => {
    const command = newScrapeCommand({ accountIds: null, startDate: '2026-11-01', source: 'manual', requestedBy: 'uid', now: NOW });
    expect(command).toMatchObject({ startDateIso: '2026-11-01T00:00:00.000Z', skipFreshWithinMs: 0 });
    expect(newScrapeCommand({ accountIds: null, source: 'manual', requestedBy: 'uid', now: NOW })).not.toHaveProperty('startDateIso');
  });
});

describe('parseRequestTrust', () => {
  it('reads the account, which is required', () => {
    expect(parseRequestTrust({ accountId: 'poalim' })).toEqual({ accountId: 'poalim' });
    expect(() => parseRequestTrust({})).toThrow(RequestError);
    expect(() => parseRequestTrust({ accountId: 'Max/1' })).toThrow(RequestError);
  });
});

describe('decideTrustRequest', () => {
  const trust = (overrides: Partial<ActiveCommand> = {}) => ({
    id: 't1',
    type: 'trust',
    accountIds: ['poalim'],
    status: 'running' as const,
    expiresAtIso: '2026-12-21T10:05:00.000Z',
    ...overrides
  });

  it('is busy while a trust of the same account waits or runs', () => {
    expect(decideTrustRequest({ accountId: 'poalim', active: [trust()], now: NOW })).toEqual({ outcome: 'busy', commandId: 't1' });
  });

  it('queues beside a scrape, a trust of another account, or a pending trust past its deadline', () => {
    const active = [
      { ...trust({ id: 's1' }), type: 'scrape' },
      trust({ id: 't2', accountIds: ['other'] }),
      trust({ id: 't3', status: 'pending', expiresAtIso: '2026-12-21T09:00:00.000Z' })
    ];
    expect(decideTrustRequest({ accountId: 'poalim', active, now: NOW })).toEqual({ outcome: 'queue' });
  });
});

describe('newTrustCommand', () => {
  it('is a pending trust of one account that expires like a manual scrape', () => {
    expect(newTrustCommand({ accountId: 'poalim', requestedBy: 'uid', now: NOW })).toEqual({
      type: 'trust',
      accountIds: ['poalim'],
      source: 'manual',
      requestedBy: 'uid',
      requestedAtIso: '2026-12-21T10:00:00.000Z',
      status: 'pending',
      startedAtIso: null,
      finishedAtIso: null,
      expiresAtIso: '2026-12-21T10:10:00.000Z',
      step: null,
      code: null,
      codeRefused: false,
      error: null
    });
  });
});

describe('parseSubmitTrustCode', () => {
  it('keeps the digits of a 4 to 8 digit code', () => {
    expect(parseSubmitTrustCode({ commandId: 'abc123', code: ' 123-456 ' })).toEqual({ commandId: 'abc123', code: '123456' });
  });

  it.each([
    ['no code', { commandId: 'abc123' }],
    ['a code with letters', { commandId: 'abc123', code: '12a456' }],
    ['a code too short', { commandId: 'abc123', code: '123' }],
    ['a bad command id', { commandId: 'a/b', code: '123456' }]
  ])('refuses %s', (_case, data) => {
    expect(() => parseSubmitTrustCode(data)).toThrow(RequestError);
  });
});

describe('acceptTrustCode', () => {
  it('stores the code and moves the trust to checking it', () => {
    expect(acceptTrustCode({ type: 'trust', status: 'running', step: 'waiting-for-code' }, '123456')).toEqual({
      code: '123456',
      step: 'checking-code',
      codeRefused: false
    });
  });

  it('refuses a code nothing waits for', () => {
    expect(() => acceptTrustCode(undefined, '123456')).toThrow('No such device trust.');
    expect(() => acceptTrustCode({ type: 'trust', status: 'done', step: null }, '123456')).toThrow(
      'not waiting for a code'
    );
    expect(() => acceptTrustCode({ type: 'trust', status: 'running', step: 'checking-code' }, '123456')).toThrow(
      'not waiting for a code'
    );
  });
});
