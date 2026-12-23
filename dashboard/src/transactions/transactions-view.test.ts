import { describe, expect, it } from 'vitest';
import type { Classification } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';
import { describeRun, EMPTY_FILTERS, filterTransactions, NEEDS_CATEGORY, NOT_CATEGORIZED, resetManualQuestion } from './transactions-view.js';

function tx(id: string, description: string, classification?: Classification): HomeTransaction {
  return { id, description, memo: '', accountId: 'cal_1', classification } as HomeTransaction;
}
const fromMap = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: false });
const manual = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: true });

describe('filterTransactions', () => {
  const rows = [tx('a', 'Wolt', fromMap('restaurants')), tx('b', 'PayPal', fromMap(null)), tx('c', 'New shop')];

  it('filters by category, needing a category, and not categorized', () => {
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: 'restaurants' }).map((t) => t.id)).toEqual(['a']);
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: NEEDS_CATEGORY }).map((t) => t.id)).toEqual(['b']);
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: NOT_CATEGORIZED }).map((t) => t.id)).toEqual(['c']);
  });

  it('filters by text, ignoring case', () => {
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, text: 'pay' }).map((t) => t.id)).toEqual(['b']);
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
  it('summarizes a run with and without the model', () => {
    expect(describeRun({ model: 'gemini', categorized: 12, newNames: 3, askEachTimeNames: 1, failedNames: 1 })).toBe(
      '12 transactions categorized; 3 new names from gemini (1 set to ask each time); 1 name failed; run again to retry.'
    );
    expect(describeRun({ model: null, categorized: 1, newNames: 0, askEachTimeNames: 0, failedNames: 0 })).toBe('1 transaction categorized.');
  });
});
