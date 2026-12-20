import { describe, expect, it } from 'vitest';
import type { SystemEvent } from '../../../functions/src/system/api.js';
import {
  companyById,
  COMPANY_OPTIONS,
  filledFields,
  lastScrapeOf,
  loginLines,
  suggestAccountName,
  toAccountName
} from './bank-accounts-view.js';

function scrape(atIso: string, results: Record<string, unknown>): SystemEvent {
  return {
    id: atIso,
    kind: 'scrape',
    atIso,
    imageVersion: null,
    ok: true,
    details: { startedAtIso: atIso, durationMs: 1, results }
  } as SystemEvent;
}

describe('lastScrapeOf', () => {
  const okResult = {
    status: 'ok',
    startDate: '',
    accountsUpdated: 1,
    transactionsUpserted: 1,
    transactionsSkipped: 0,
    stalePendingRemoved: 0
  };
  const events: SystemEvent[] = [
    { id: 'b', kind: 'container_start', atIso: '2026-12-21T05:00:00Z', imageVersion: null, ok: true, details: {} },
    scrape('2026-12-18T06:00:00Z', { max: { status: 'error', message: 'bad password' } }),
    scrape('2026-12-15T06:00:00Z', { max: okResult, isracard: okResult })
  ];

  it('returns the newest scrape that includes the account', () => {
    expect(lastScrapeOf(events, 'max')).toEqual({
      atIso: '2026-12-18T06:00:00Z',
      result: { status: 'error', message: 'bad password' }
    });
    expect(lastScrapeOf(events, 'isracard')?.atIso).toBe('2026-12-15T06:00:00Z');
  });

  it('returns undefined for an account not scraped yet, or before history loads', () => {
    expect(lastScrapeOf(events, 'new_account')).toBeUndefined();
    expect(lastScrapeOf(undefined, 'max')).toBeUndefined();
  });
});

describe('COMPANY_OPTIONS / filledFields', () => {
  it('sorts companies by name', () => {
    const names = COMPANY_OPTIONS.map((company) => company.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });

  it('keeps only fields with a value', () => {
    expect(filledFields({ username: '', password: 'new' })).toEqual({ password: 'new' });
  });
});

describe('loginLines', () => {
  it('labels fields in the bank form order, unknown keys last', () => {
    const login = { password: 'p', extra: 'x', id: '123', card6Digits: '654321' };
    expect(loginLines(companyById('isracard'), login)).toEqual([
      { label: 'ID number', value: '123' },
      { label: 'Card last 6 digits', value: '654321' },
      { label: 'Password', value: 'p' },
      { label: 'extra', value: 'x' }
    ]);
  });

  it('falls back to keys for a company not offered here', () => {
    expect(loginLines(undefined, { email: 'a@b.c' })).toEqual([{ label: 'email', value: 'a@b.c' }]);
  });
});

describe('toAccountName', () => {
  it('lowercases and turns spaces and dashes into _', () => {
    expect(toAccountName('Cal David')).toBe('cal_david');
    expect(toAccountName('max-family  2')).toBe('max_family_2');
  });

  it('drops characters a name cannot hold and caps the length', () => {
    expect(toAccountName('cal/דוד!')).toBe('cal');
    expect(toAccountName('x'.repeat(50))).toHaveLength(40);
  });
});

describe('suggestAccountName', () => {
  it('uses the company id, numbered when taken', () => {
    expect(suggestAccountName('visaCal', [])).toBe('visacal');
    expect(suggestAccountName('visaCal', ['visacal'])).toBe('visacal_2');
    expect(suggestAccountName('visaCal', ['visacal', 'visacal_2'])).toBe('visacal_3');
  });
});
