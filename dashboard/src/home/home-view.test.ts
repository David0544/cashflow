import { describe, expect, it } from 'vitest';
import {
  amountTone,
  activeMonthShortcut,
  previousMonthsRange,
  moneyParts,
  accountLabel,
  accountLabels,
  categoryLabel,
  chargesByAccount,
  excludedCategoryIds,
  formatMoney,
  isStale,
  isValidRange,
  lastDaysRange,
  monthRange,
  parseDaysBack,
  rangeBounds,
  spendingByCategory,
  startOfDayIso,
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

function classified(category: 'groceries' | 'restaurants' | 'own_transfers') {
  return { category, subCategory: null, byUser: false };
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

describe('activeMonthShortcut', () => {
  const now = new Date(2026, 11, 25);

  it('names the shortcut whose dates are shown', () => {
    expect(activeMonthShortcut({ from: '2026-12-01', to: '2026-12-31' }, now)).toBe('thisMonth');
    expect(activeMonthShortcut({ from: '2026-11-01', to: '2026-11-30' }, now)).toBe('lastMonth');
    expect(activeMonthShortcut({ from: '2026-10-01', to: '2026-11-30' }, now)).toBe('previousTwoMonths');
  });

  it('names none for other dates', () => {
    expect(activeMonthShortcut({ from: '2026-11-25', to: '2026-12-25' }, now)).toBeUndefined();
  });
});

describe('previousMonthsRange', () => {
  it('covers the whole months before this one, not this one', () => {
    expect(previousMonthsRange(new Date(2026, 11, 25), 2)).toEqual({ from: '2026-10-01', to: '2026-11-30' });
    expect(previousMonthsRange(new Date(2026, 0, 31), 2)).toEqual({ from: '2025-11-01', to: '2025-12-31' });
  });
});

describe('lastDaysRange', () => {
  it('runs from that many days before today through today, across months and years', () => {
    expect(lastDaysRange(new Date(2026, 11, 24, 15, 30), 30)).toEqual({ from: '2026-11-24', to: '2026-12-24' });
    expect(lastDaysRange(new Date(2026, 0, 10), 90)).toEqual({ from: '2025-10-12', to: '2026-01-10' });
  });
});

describe('parseDaysBack', () => {
  it('takes whole numbers from 1 to 3650 only', () => {
    expect(parseDaysBack(' 45 ')).toBe(45);
    expect(parseDaysBack('0')).toBeUndefined();
    expect(parseDaysBack('3651')).toBeUndefined();
    expect(parseDaysBack('1.5')).toBeUndefined();
    expect(parseDaysBack('')).toBeUndefined();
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

describe('amountTone', () => {
  it('is out below zero, in above, none at zero', () => {
    expect(amountTone(-12.5)).toBe('out');
    expect(amountTone(3)).toBe('in');
    expect(amountTone(0)).toBeUndefined();
  });
});

describe('moneyParts', () => {
  it('lists each currency, shekels first, then the others by code', () => {
    expect(moneyParts({ USD: 2, EUR: -1, ILS: -10 })).toEqual([
      { currency: 'ILS', amount: -10 },
      { currency: 'EUR', amount: -1 },
      { currency: 'USD', amount: 2 }
    ]);
    expect(moneyParts({})).toEqual([]);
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
      tx({ signedAmount: -50, classification: classified('restaurants') }),
      tx({ signedAmount: -100, classification: classified('groceries') }),
      tx({ signedAmount: -30, classification: classified('groceries') }),
      tx({ signedAmount: -20 }),
      tx({ direction: 'credit', signedAmount: 999, classification: classified('groceries') })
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
    expect(result.leftOut).toEqual([]);
  });
});

describe('categories left out of totals (ADR-020)', () => {
  const excluded = excludedCategoryIds([
    { id: 'groceries', label: 'Groceries', description: 'd', subCategories: [] },
    { id: 'own_transfers', label: 'Own transfers', description: 'd', subCategories: [], excludeFromTotals: true }
  ]);
  const out = tx({ id: 'out', signedAmount: -1000, classification: classified('own_transfers') });
  const back = tx({ id: 'back', direction: 'credit', signedAmount: 1000, classification: classified('own_transfers') });
  const food = tx({ id: 'food', signedAmount: -50, classification: classified('groceries') });

  it('lists only the flagged categories', () => {
    expect([...excluded]).toEqual(['own_transfers']);
  });

  it('counts their rows in no total and no spending row', () => {
    expect(totals([out, back, food], excluded)).toEqual({ out: { ILS: 50 }, in: {}, net: { ILS: -50 }, pendingCount: 0 });
    expect(spendingByCategory([out, food], excluded).map((row) => row.category)).toEqual(['groceries']);
  });

  it('moves their rows from income and outgoing to left out', () => {
    const result = splitByDirection([out, back, food], excluded);
    expect(result.outgoing.map((row) => row.id)).toEqual(['food']);
    expect(result.income).toEqual([]);
    expect(result.leftOut.map((row) => row.id).sort()).toEqual(['back', 'out']);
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

describe('startOfDayIso', () => {
  it('is local midnight of the same day', () => {
    expect(startOfDayIso(new Date(2026, 11, 21, 15, 30))).toBe(new Date(2026, 11, 21).toISOString());
  });
});

describe('chargesByAccount', () => {
  const jan2 = new Date(2027, 0, 2).toISOString();
  const jan2Later = new Date(2027, 0, 2, 3).toISOString();
  const feb2 = new Date(2027, 1, 2).toISOString();

  it('sums the earliest upcoming charge day per account, refunds lowering it', () => {
    const charges = chargesByAccount(
      [
        tx({ accountId: 'cal_1', processedDate: feb2, signedAmount: -999 }),
        tx({ accountId: 'cal_1', processedDate: jan2, signedAmount: -100 }),
        tx({ accountId: 'cal_1', processedDate: jan2Later, signedAmount: -50 }),
        tx({ accountId: 'cal_1', processedDate: jan2, direction: 'credit', signedAmount: 30 }),
        tx({ accountId: 'cal_1', processedDate: jan2, signedAmount: -5, chargedCurrency: 'USD' }),
        tx({ accountId: 'isra_1', processedDate: feb2, signedAmount: -10 })
      ],
      []
    );
    expect(charges.get('cal_1')?.next).toEqual({ dateIso: jan2, amount: { ILS: 120, USD: 5 }, count: 4 });
    expect(charges.get('isra_1')?.next).toEqual({ dateIso: feb2, amount: { ILS: 10 }, count: 1 });
  });

  it('leaves pending rows out of the next charge and totals them apart', () => {
    const charges = chargesByAccount(
      [tx({ accountId: 'cal_1', processedDate: jan2, status: 'pending', signedAmount: -40 })],
      [tx({ accountId: 'cal_1', status: 'pending', signedAmount: -40 }), tx({ accountId: 'cal_1', signedAmount: -7 })]
    );
    expect(charges.get('cal_1')).toEqual({ next: null, pending: { ILS: 40 } });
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

describe('categoryLabel', () => {
  const categories = [{ id: 'restaurants' as const, label: 'Eating out', description: 'd', subCategories: [] }];

  it("uses the list's label, else the built-in one", () => {
    expect(categoryLabel('restaurants', categories)).toBe('Eating out');
    expect(categoryLabel('groceries', categories)).toBe('Groceries');
    expect(categoryLabel(UNCATEGORIZED, categories)).toBe('Not categorized yet');
    expect(categoryLabel(UNCATEGORIZED, categories, 'טרם סווג')).toBe('טרם סווג');
  });
});

