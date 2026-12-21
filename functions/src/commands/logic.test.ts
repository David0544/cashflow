import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { decideScrapeRequest, newScrapeCommand, parseRequestScrape, type ActiveCommand } from './logic.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');

describe('parseRequestScrape', () => {
  it('reads one account, or nothing for all', () => {
    expect(parseRequestScrape({ accountId: 'max_card' })).toEqual({ accountId: 'max_card' });
    expect(parseRequestScrape({})).toEqual({ accountId: null });
    expect(parseRequestScrape(undefined)).toEqual({ accountId: null });
  });

  it('rejects an invalid account name', () => {
    expect(() => parseRequestScrape({ accountId: 'Max/1' })).toThrow(RequestError);
  });
});

function active(id: string, accountIds: string[] | null, expiresAtIso: string | null = null): ActiveCommand {
  return { id, accountIds, status: 'pending', expiresAtIso };
}

describe('decideScrapeRequest', () => {
  const base = { accountId: 'max_card', active: [], lastSuccessAtIso: undefined, now: NOW };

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

  it('for all accounts, is busy only behind another all, and never fresh', () => {
    const all = { ...base, accountId: null, lastSuccessAtIso: '2026-12-21T09:59:00.000Z' };
    expect(decideScrapeRequest({ ...all, active: [active('c1', ['max_card'])] })).toEqual({ outcome: 'queue' });
    expect(decideScrapeRequest({ ...all, active: [active('all', null)] })).toMatchObject({ outcome: 'busy' });
  });
});

describe('newScrapeCommand', () => {
  it('builds a pending manual command that expires after 10 minutes', () => {
    expect(newScrapeCommand({ accountId: 'max_card', source: 'manual', requestedBy: 'uid', now: NOW })).toEqual({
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
    expect(newScrapeCommand({ accountId: null, source: 'schedule', requestedBy: null, now: NOW })).toMatchObject({
      accountIds: null,
      expiresAtIso: null
    });
  });
});
