import { describe, expect, it } from 'vitest';
import type { Classification } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';
import {
  categorizeQuestion,
  describeRun,
  EMPTY_FILTERS,
  filterTransactions,
  isAskEachTimeRow,
  askEachTimeQuestion,
  NEEDS_CATEGORY,
  NOT_CATEGORIZED
} from './transactions-view.js';

function tx(id: string, description: string, classification?: Classification): HomeTransaction {
  return { id, description, memo: '', accountId: 'cal_1', classification } as HomeTransaction;
}
const byName = (category: Classification['category']): Classification => ({ category, subCategory: null, source: 'ai', byName: true });
const own = (category: Classification['category']): Classification => ({ category, subCategory: null, source: 'admin', byName: false });

describe('filterTransactions', () => {
  const rows = [tx('a', 'Wolt', byName('restaurants')), tx('b', 'PayPal', own(null)), tx('c', 'New shop')];

  it('filters by category, needing a category, and not categorized', () => {
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: 'restaurants' }).map((t) => t.id)).toEqual(['a']);
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: NEEDS_CATEGORY }).map((t) => t.id)).toEqual(['b']);
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, category: NOT_CATEGORIZED }).map((t) => t.id)).toEqual(['c']);
  });

  it('filters by text, ignoring case', () => {
    expect(filterTransactions(rows, { ...EMPTY_FILTERS, text: 'pay' }).map((t) => t.id)).toEqual(['b']);
  });
});

describe('isAskEachTimeRow', () => {
  it('reads the name entry by normalized description', () => {
    expect(isAskEachTimeRow(tx('b', ' PayPal '), { paypal: { askEachTime: true, source: 'ai' } })).toBe(true);
    expect(isAskEachTimeRow(tx('a', 'Wolt'), { wolt: { category: 'restaurants', subCategory: null, source: 'ai' } })).toBe(false);
    expect(isAskEachTimeRow(tx('c', 'New'), {})).toBe(false);
  });
});

describe('categorizeQuestion', () => {
  it('counts the rows and the hand-set categories that would be replaced', () => {
    expect(categorizeQuestion([tx('a', 'x', byName('other')), tx('b', 'y', own('travel')), tx('c', 'z', own(null)), tx('d', 'w')])).toBe(
      'Categorize 4 transactions as new, from the name map (new names go to the AI)? 1 category you set by hand will be replaced.'
    );
    expect(categorizeQuestion([tx('a', 'x')])).toBe('Categorize 1 transaction as new, from the name map (new names go to the AI)?');
  });
});

describe('askEachTimeQuestion', () => {
  it('turning on: counts the past transactions and the categories that would be cleared', () => {
    const all = [tx('a', 'PayPal', byName('shopping')), tx('b', 'paypal', byName('shopping')), tx('c', 'Other', byName('other'))];
    const question = askEachTimeQuestion(all[0], all, true);
    expect(question).toMatchObject({
      options: [
        { history: 'all', label: 'Clear all 2 past transactions', detail: '2 categories removed; set each one again.' },
        { history: 'fromNow', label: 'Only from now on' }
      ]
    });
  });

  it('turning off: counts hand-set categories and those still needing one', () => {
    const all = [tx('a', 'PayPal', own('subscriptions')), tx('b', 'PayPal', own('travel')), tx('c', 'PayPal', own(null))];
    const question = askEachTimeQuestion(all[0], all, false);
    expect(question).toMatchObject({
      title: expect.stringContaining('Subscriptions'),
      options: [
        { history: 'all', label: 'Apply to all 3 past transactions', detail: 'Replaces 2 categories set by hand.' },
        { history: 'fromNow', detail: 'Categories set by hand stay; 1 still needing one get it.' }
      ]
    });
  });

  it('turning off needs the row category first', () => {
    expect(askEachTimeQuestion(tx('c', 'PayPal', own(null)), [], false)).toHaveProperty('error');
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
