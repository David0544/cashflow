import { describe, expect, it } from 'vitest';
import type { Classification } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';
import {
  clickSelects,
  withNotes,
  notesToReplace,
  selectionEdit,
  selectedRows,
  selectionEditLabel,
  dayHeading,
  groupByDay,
  describeReset,
  describeRun,
  describeSetCategory,
  EMPTY_FILTERS,
  filterTransactions,
  parseAmountBound,
  NEEDS_CATEGORY,
  NO_SUB_CATEGORY,
  NOT_CATEGORIZED,
  isSelectAllKey,
  nextSelection,
  resetManualQuestion,
  shownSelection,
  resetQuestion
} from './transactions-view.js';

function tx(id: string, description: string, classification?: Classification): HomeTransaction {
  return { id, description, memo: '', accountId: 'cal_1', classification } as HomeTransaction;
}
const fromMap = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: false });
const manual = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: true });

describe('selectedRows', () => {
  it('keeps the selected rows, in their order', () => {
    const rows = [tx('a', 'A'), tx('b', 'B'), tx('c', 'C')];
    expect(selectedRows(rows, new Set(['c', 'a', 'gone'])).map((row) => row.id)).toEqual(['a', 'c']);
  });
});

describe('selectionEdit', () => {
  it('sets what was filled in', () => {
    expect(selectionEdit('health', '', '')).toEqual({ category: { category: 'health', subCategory: null } });
    expect(selectionEdit('health', 'pharmacy', ' Trip ')).toEqual({ category: { category: 'health', subCategory: 'pharmacy' }, note: 'Trip' });
    expect(selectionEdit(undefined, '', 'Trip')).toEqual({ note: 'Trip' });
  });

  it('is nothing to apply without a category or a note', () => {
    expect(selectionEdit(undefined, '', '  ')).toBeUndefined();
  });

  it('removes the notes when asked, whatever was typed', () => {
    expect(selectionEdit(undefined, '', 'Trip', true)).toEqual({ note: '' });
  });
});

describe('withNotes', () => {
  it('keeps the rows with a note', () => {
    const rows = [{ ...tx('a', 'A'), note: 'Trip' }, { ...tx('b', 'B'), note: ' ' }, tx('c', 'C')];
    expect(withNotes(rows).map((row) => row.id)).toEqual(['a']);
  });
});

describe('notesToReplace', () => {
  it('counts the rows whose other note would be replaced', () => {
    const rows = [
      { ...tx('a', 'A'), note: 'Trip' },
      { ...tx('b', 'B'), note: 'Gift' },
      { ...tx('c', 'C'), note: '' },
      tx('d', 'D')
    ];
    expect(notesToReplace(rows, 'Trip')).toBe(1);
    expect(notesToReplace(rows, 'New')).toBe(2);
  });
});

describe('selectionEditLabel', () => {
  it('names the running action, or Edit', () => {
    expect(selectionEditLabel(undefined)).toBe('Edit');
    expect(selectionEditLabel('saveTransaction')).toBe('Edit');
    expect(selectionEditLabel('categorize')).toBe('Categorizing…');
  });
});

describe('filterTransactions', () => {
  const rows = [tx('a', 'Wolt', fromMap('restaurants')), tx('b', 'PayPal', fromMap(null)), tx('c', 'New shop')];

  it('filters by category, needing a category, and not categorized', () => {
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: 'restaurants' }).map((t) => t.id)).toEqual(['a']);
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: NEEDS_CATEGORY }).map((t) => t.id)).toEqual(['b']);
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: NOT_CATEGORIZED }).map((t) => t.id)).toEqual(['c']);
  });

  it('filters by sub-category, or by having none', () => {
    const subRows = [
      tx('a', 'Burger', { category: 'restaurants', subCategory: 'Fast food', byUser: false }),
      tx('b', 'Aroma', { category: 'restaurants', subCategory: 'Cafe', byUser: false }),
      tx('c', 'Wolt', fromMap('restaurants'))
    ];
    const restaurants = { ...EMPTY_FILTERS, category: 'restaurants' as const };
    expect(filterTransactions(subRows, { ...restaurants, subCategory: 'Cafe' }).map((t) => t.id)).toEqual(['b']);
    expect(filterTransactions(subRows, { ...restaurants, subCategory: NO_SUB_CATEGORY }).map((t) => t.id)).toEqual(['c']);
    expect(filterTransactions(subRows, restaurants).map((t) => t.id)).toEqual(['a', 'b', 'c']);
  });

  it('filters by text, ignoring case', () => {
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, text: 'pay' }).map((t) => t.id)).toEqual(['b']);
  });

  it('matches the text in a note too', () => {
    const noted = [...rows, { ...tx('d', 'Shop'), note: 'Eilat trip' }];
    expect(filterTransactions(noted, { ...EMPTY_FILTERS, text: 'eilat' }).map((t) => t.id)).toEqual(['d']);
  });

  it('filters by amount without its sign, bounds included, each side optional', () => {
    const priced = [
      { ...tx('a', 'Shop'), signedAmount: -50 },
      { ...tx('b', 'Refund'), signedAmount: 200 },
      { ...tx('c', 'Rent'), signedAmount: -1200 }
    ];
    const ids = (minAmount: string, maxAmount: string) => filterTransactions(priced, { ...EMPTY_FILTERS, minAmount, maxAmount }).map((t) => t.id);
    expect(ids('50', '200')).toEqual(['a', 'b']);
    expect(ids('100', '')).toEqual(['b', 'c']);
    expect(ids('', '1,200')).toEqual(['a', 'b', 'c']);
    expect(ids('abc', '')).toEqual(['a', 'b', 'c']);
  });

  it('filters by direction, alone or with an amount', () => {
    const flows = [
      { ...tx('a', 'Shop'), signedAmount: -50, direction: 'debit' as const },
      { ...tx('b', 'Salary'), signedAmount: 9000, direction: 'credit' as const },
      { ...tx('c', 'Zero'), signedAmount: 0, direction: 'neutral' as const },
      { ...tx('d', 'Client'), signedAmount: 300, direction: 'credit' as const }
    ];
    const ids = (direction: 'credit' | 'debit' | '', minAmount = '') => filterTransactions(flows, { ...EMPTY_FILTERS, direction, minAmount }).map((t) => t.id);
    expect(ids('credit')).toEqual(['b', 'd']);
    expect(ids('debit')).toEqual(['a']);
    expect(ids('')).toEqual(['a', 'b', 'c', 'd']);
    expect(ids('credit', '1000')).toEqual(['b']);
  });

  it('compares signed amounts once a bound is negative', () => {
    const priced = [
      { ...tx('a', 'Shop'), signedAmount: -50 },
      { ...tx('b', 'Refund'), signedAmount: 200 },
      { ...tx('c', 'Rent'), signedAmount: -1200 }
    ];
    const ids = (minAmount: string, maxAmount: string) => filterTransactions(priced, { ...EMPTY_FILTERS, minAmount, maxAmount }).map((t) => t.id);
    expect(ids('-1,500', '-100')).toEqual(['c']);
    expect(ids('-100', '')).toEqual(['a', 'b']);
    expect(ids('', '\u221210')).toEqual(['a', 'c']);
    expect(ids('-', '')).toEqual(['a', 'b', 'c']);
  });
});

describe('parseAmountBound', () => {
  it('reads plain, comma-grouped and negative numbers; nothing else is a bound', () => {
    expect(parseAmountBound('1,200.5')).toBe(1200.5);
    expect(parseAmountBound(' -30 ')).toBe(-30);
    expect(parseAmountBound('-')).toBeUndefined();
    expect(parseAmountBound('')).toBeUndefined();
    expect(parseAmountBound('12a')).toBeUndefined();
  });
});

describe('resetManualQuestion', () => {
  it('asks nothing when no selected row was set manually', () => {
    expect(resetManualQuestion([tx('a', 'x', fromMap('other')), tx('b', 'y')])).toBeUndefined();
  });

  it('counts the rows set manually', () => {
    expect(resetManualQuestion([tx('a', 'x', manual('travel')), tx('b', 'y', fromMap('other')), tx('c', 'z')])).toBe(
      '1 of the 3 selected transactions has a category set manually. Reset it too?'
    );
    expect(resetManualQuestion([tx('a', 'x', manual('travel')), tx('b', 'y', manual('other'))])).toBe(
      'All 2 selected transactions have a category set manually. Reset them too?'
    );
    expect(resetManualQuestion([tx('a', 'x', manual('travel'))])).toBe('The selected transaction has a category set manually. Reset it too?');
  });
});

describe('describeRun', () => {
  it('summarizes where categories came from, with and without the model', () => {
    expect(describeRun({ model: 'gemini', categorized: 12, fromMap: 15, fromAi: 3, needCategory: 2, newNames: 2, failedNames: 1 })).toBe(
      '18 transactions categorized: 15 from the name map, 3 by gemini (2 new names); 2 need a category; 12 changed; 1 name failed; run again to retry.'
    );
    expect(describeRun({ model: null, categorized: 0, fromMap: 1, fromAi: 0, needCategory: 1, newNames: 0, failedNames: 0 })).toBe(
      '1 transaction categorized: 1 from the name map; 1 needs a category; 0 changed.'
    );
  });
});

describe('clickSelects', () => {
  it('selects on a click, but on a tap only in selection mode', () => {
    expect(clickSelects('mouse', false)).toBe(true);
    expect(clickSelects('touch', false)).toBe(false);
    expect(clickSelects('touch', true)).toBe(true);
  });
});

describe('isSelectAllKey', () => {
  const press = (code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
    code,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    ...mods
  });

  it('accepts Ctrl+A and ⌘A, by the physical key', () => {
    expect(isSelectAllKey(press('KeyA', { ctrlKey: true }))).toBe(true);
    expect(isSelectAllKey(press('KeyA', { metaKey: true }))).toBe(true);
  });

  it('refuses A alone, other keys and extra modifiers', () => {
    expect(isSelectAllKey(press('KeyA'))).toBe(false);
    expect(isSelectAllKey(press('KeyS', { ctrlKey: true }))).toBe(false);
    expect(isSelectAllKey(press('KeyA', { ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(isSelectAllKey(press('KeyA', { ctrlKey: true, altKey: true }))).toBe(false);
  });
});

describe('nextSelection', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const click = (id: string, options: { anchor?: string; add?: boolean; range?: boolean } = {}) => ({
    id,
    anchor: options.anchor,
    add: options.add ?? false,
    range: options.range ?? false
  });
  const after = (selected: string[], ...args: Parameters<typeof click>) => [...nextSelection(ids, new Set(selected), click(...args))].sort();

  it('selects only the clicked row on a plain click, or clears it when it was the only one', () => {
    expect(after(['a', 'c'], 'b')).toEqual(['b']);
    expect(after(['a', 'b'], 'b')).toEqual(['b']);
    expect(after(['b'], 'b')).toEqual([]);
  });

  it('adds or removes one row, keeping the rest, with Ctrl or in touch selection mode', () => {
    expect(after(['a'], 'c', { add: true })).toEqual(['a', 'c']);
    expect(after(['a', 'c'], 'c', { add: true })).toEqual(['a']);
  });

  it('selects the range from the last row clicked, in either direction, replacing or added', () => {
    expect(after(['e'], 'd', { anchor: 'b', range: true })).toEqual(['b', 'c', 'd']);
    expect(after([], 'a', { anchor: 'c', range: true })).toEqual(['a', 'b', 'c']);
    expect(after(['e'], 'd', { anchor: 'b', range: true, add: true })).toEqual(['b', 'c', 'd', 'e']);
  });

  it('acts as a click without range when the last row clicked is not shown', () => {
    expect(after(['a'], 'c', { anchor: 'gone', range: true })).toEqual(['c']);
  });
});

describe('shownSelection', () => {
  it('drops selected rows that are not shown, and keeps the same set when none is hidden', () => {
    const selected = new Set(['a', 'x']);
    expect([...shownSelection(selected, ['a', 'b'])]).toEqual(['a']);
    const all = new Set(['a']);
    expect(shownSelection(all, ['a', 'b'])).toBe(all);
  });
});

describe('describeSetCategory', () => {
  it('names how many were set, and to what', () => {
    expect(describeSetCategory(12, 'Groceries')).toBe('12 transactions set to Groceries.');
    expect(describeSetCategory(1, 'Restaurants')).toBe('1 transaction set to Restaurants.');
  });
});

describe('resetQuestion', () => {
  it('asks how many, and warns about categories set manually', () => {
    expect(resetQuestion([tx('a', 'Wolt', fromMap('restaurants')), tx('b', 'New shop')])).toBe(
      'Reset 2 transactions to not categorized? The next scrape categorizes them again from the name map.'
    );
    expect(resetQuestion([tx('a', 'Wolt', manual('groceries')), tx('b', 'Bit', fromMap(null))])).toBe(
      'Reset 2 transactions to not categorized? 1 has a category set manually. The next scrape categorizes them again from the name map.'
    );
    expect(resetQuestion([tx('a', 'Wolt', manual('groceries')), tx('b', 'Bit', manual('transfers_cash'))])).toBe(
      'Reset 2 transactions to not categorized? All of them have a category set manually. The next scrape categorizes them again from the name map.'
    );
  });
});

describe('describeReset', () => {
  it('names how many were reset', () => {
    expect(describeReset(3)).toBe('3 transactions reset to not categorized.');
  });
});

describe('groupByDay', () => {
  // Local noon, so the day is the same in every time zone the tests run in.
  const at = (day: string, id: string) => ({ id, date: new Date(`${day}T12:00:00`).toISOString() });

  it("puts each day's rows under it, in the order the days first appear", () => {
    const rows = [at('2026-12-24', 'a'), at('2026-12-24', 'b'), at('2026-12-23', 'c'), at('2026-12-24', 'd')];
    expect(groupByDay(rows)).toEqual([
      { day: '2026-12-24', rows: [rows[0], rows[1], rows[3]] },
      { day: '2026-12-23', rows: [rows[2]] }
    ]);
    expect(groupByDay([])).toEqual([]);
  });
});

describe('dayHeading', () => {
  const now = new Date('2026-12-25T10:00:00');

  it('names the weekday and the month, in the language', () => {
    expect(dayHeading('2026-12-24', 'en', now)).toBe('Thursday 24 December');
    expect(dayHeading('2026-12-24', 'he', now)).toContain('חמישי');
  });

  it('adds the year only for another year', () => {
    expect(dayHeading('2025-12-24', 'en', now)).toBe('Wednesday, 24 December 2025');
  });
});
