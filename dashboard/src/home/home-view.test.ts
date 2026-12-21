import { describe, expect, it } from 'vitest';
import {
  accountLabel,
  accountLabels,
  formatMoney,
  isStale,
  isValidRange,
  monthRange,
  rangeBounds,
  spendingByCategory,
  splitByDirection,
  totals,
  UNCATEGORIZED,
  type HomeAccount,
  type HomeTransaction
} from './home-view.js';

function tx(overrides: Partial<HomeTransaction>): HomeTransaction {
  return {
    id: 't',
    accountId: 'isracard_main_1234',
    companyId: 'isracard',
    date: '2026-12-03T22:00:00.000Z',
    processedDate: null,
    originalAmount: -100,
    originalCurrency: 'ILS',
    chargedAmount: -100,
    chargedCurrency: 'ILS',
    description: 'Shop',
    memo: '',
    status: 'completed',
    type: 'normal',
    direction: 'debit',
    signedAmount: -100,
    updatedAtIso: '2026-12-21T04:00:00.000Z',
    ...overrides
  };
}

function classified(category: 'groceries' | 'restaurants') {
  return {
    category,
    subCategory: '',
    cadence: 'unknown' as const,
    confidence: 0.9,
    model: 'm',
    classifiedAtIso: '2026-12-21T04:00:00.000Z'
  };
}

const account: HomeAccount = {
  id: 'isracard_main_1234',
  configId: 'isracard_main',
  companyId: 'isracard',
  accountNumber: '1234',
  balance: null,
  currency: 'ILS',
  lastUpdatedIso: '2026-12-21T04:00:00.000Z'
};

describe('monthRange', () => {
  it('covers the calendar month of a date', () => {
    expect(monthRange(new Date(2026, 11, 21))).toEqual({ from: '2026-12-01', to: '2026-12-31' });
  });

  it('moves across years', () => {
    expect(monthRange(new Date(2026, 0, 15), -1)).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(monthRange(new Date(2028, 1, 10))).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
});

describe('rangeBounds', () => {
  it('runs from local midnight of the first day to local midnight after the last', () => {
    expect(rangeBounds({ from: '2026-12-01', to: '2026-12-31' })).toEqual({
      startIso: new Date(2026, 11, 1).toISOString(),
      endIso: new Date(2027, 0, 1).toISOString()
    });
  });
});

describe('isValidRange', () => {
  it('accepts ordered full dates and rejects empty or reversed ones', () => {
    expect(isValidRange({ from: '2026-12-01', to: '2026-12-01' })).toBe(true);
    expect(isValidRange({ from: '', to: '2026-12-01' })).toBe(false);
    expect(isValidRange({ from: '2026-12-02', to: '2026-12-01' })).toBe(false);
  });
});

describe('totals', () => {
  it('sums money in and out per currency and counts pending rows', () => {
    const result = totals([
      tx({ signedAmount: -100 }),
      tx({ signedAmount: -20, chargedCurrency: 'USD', status: 'pending' }),
      tx({ direction: 'credit', signedAmount: 500 }),
      tx({ direction: 'neutral', signedAmount: 0 })
    ]);
    expect(result).toEqual({
      out: { ILS: 100, USD: 20 },
      in: { ILS: 500 },
      net: { ILS: 400, USD: -20 },
      pendingCount: 1
    });
  });
});

describe('spendingByCategory', () => {
  it('groups money out by category, uncategorized included, largest first', () => {
    const rows = spendingByCategory([
      tx({ signedAmount: -50, ai: classified('restaurants') }),
      tx({ signedAmount: -100, ai: classified('groceries') }),
      tx({ signedAmount: -30, ai: classified('groceries') }),
      tx({ signedAmount: -20 }),
      tx({ direction: 'credit', signedAmount: 999, ai: classified('groceries') })
    ]);
    expect(rows.map(({ category, amount, count }) => ({ category, amount, count }))).toEqual([
      { category: 'groceries', amount: { ILS: 130 }, count: 2 },
      { category: 'restaurants', amount: { ILS: 50 }, count: 1 },
      { category: UNCATEGORIZED, amount: { ILS: 20 }, count: 1 }
    ]);
    expect(rows[0].share).toBeCloseTo(0.65);
  });

  it('gives foreign-only categories no share instead of dividing by zero', () => {
    const [row] = spendingByCategory([tx({ signedAmount: -20, chargedCurrency: 'USD' })]);
    expect(row.share).toBe(0);
  });
});

describe('splitByDirection', () => {
  it('splits income and outgoing rows, newest first, leaving out neutral ones', () => {
    const older = tx({ id: 'a', date: '2026-12-01T22:00:00.000Z' });
    const newer = tx({ id: 'b', date: '2026-12-05T22:00:00.000Z' });
    const income = tx({ id: 'c', direction: 'credit', signedAmount: 10 });
    const neutral = tx({ id: 'd', direction: 'neutral', signedAmount: 0 });
    const result = splitByDirection([older, income, newer, neutral]);
    expect(result.outgoing.map((row) => row.id)).toEqual(['b', 'a']);
    expect(result.income.map((row) => row.id)).toEqual(['c']);
  });
});

describe('accountLabel', () => {
  it('uses the display name when set, else the login id, plus the last 4 digits', () => {
    expect(accountLabel(account)).toBe('isracard_main ··1234');
    expect(accountLabel({ ...account, displayName: 'Family card', accountNumber: '12-345/678' })).toBe('Family card ··5678');
    expect(accountLabel({ ...account, accountNumber: '' })).toBe('isracard_main');
  });

  it('labels transactions by account doc id, falling back to the id', () => {
    const label = accountLabels([account]);
    expect(label('isracard_main_1234')).toBe('isracard_main ··1234');
    expect(label('gone_9')).toBe('gone_9');
  });
});

describe('isStale', () => {
  it('flags accounts not updated for more than 5 days', () => {
    const now = new Date('2026-12-21T12:00:00.000Z');
    expect(isStale('2026-12-17T12:00:00.000Z', now)).toBe(false);
    expect(isStale('2026-12-16T11:00:00.000Z', now)).toBe(true);
  });
});

describe('formatMoney', () => {
  it('shows ILS first, then other currencies', () => {
    expect(formatMoney({ USD: 20, ILS: 1234.5 })).toBe('₪1,234.50 + US$20.00');
    expect(formatMoney({})).toBe('—');
  });
});
