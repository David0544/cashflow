import { describe, expect, it } from 'vitest';
import type { HomeTransaction } from '../home/home-view.js';
import {
  aiCell,
  chunk,
  describeAiRun,
  diffRules,
  EMPTY_FILTERS,
  filterTransactions,
  newRuleId,
  optionLabel,
  ruleFromTransaction,
  wouldChange,
  type CategoryRule
} from './categories-view.js';

function tx(overrides: Partial<HomeTransaction>): HomeTransaction {
  return {
    id: 't',
    accountId: 'cal_1',
    companyId: 'visaCal',
    date: '2026-12-03T22:00:00.000Z',
    processedDate: null,
    originalAmount: -100,
    originalCurrency: 'ILS',
    chargedAmount: -100,
    chargedCurrency: 'ILS',
    description: 'שופרסל דיל',
    memo: '',
    status: 'completed',
    type: 'normal',
    direction: 'debit',
    signedAmount: -100,
    updatedAtIso: '2026-12-21T04:00:00.000Z',
    ...overrides
  };
}

const ai = { category: 'shopping' as const, subCategory: 'Store', cadence: 'one_off' as const, confidence: 0.8, model: 'm', classifiedAtIso: 'x' };
const manual = { category: 'health' as const, setBy: 'u', setAtIso: 'x' };
const shownBy = (source: 'manual' | 'rule' | 'ai', category: 'groceries' | 'shopping' | 'health' = 'groceries') => ({
  category,
  subCategory: null,
  source,
  ruleId: null,
  ruleSetVersion: null,
  atIso: 'x'
});

function rule(overrides: Partial<CategoryRule>): CategoryRule {
  return { id: 'r1', pattern: 'שופרסל', matchType: 'contains', category: 'groceries', subCategory: null, enabled: true, ...overrides };
}

describe('filterTransactions', () => {
  const rows = [
    tx({ id: 'a', description: 'Wolt', classification: shownBy('ai', 'shopping') }),
    tx({ id: 'b', memo: 'Gift card', accountId: 'isra_1', classification: shownBy('rule') }),
    tx({ id: 'c' })
  ];
  const ids = (filters: Partial<typeof EMPTY_FILTERS>) => filterTransactions(rows, { ...EMPTY_FILTERS, ...filters }).map((row) => row.id);

  it('filters by text in description or memo, account, category and source', () => {
    expect(ids({})).toEqual(['a', 'b', 'c']);
    expect(ids({ text: 'WOLT' })).toEqual(['a']);
    expect(ids({ text: 'gift' })).toEqual(['b']);
    expect(ids({ accountId: 'isra_1' })).toEqual(['b']);
    expect(ids({ category: 'groceries' })).toEqual(['b']);
    expect(ids({ category: 'none' })).toEqual(['c']);
    expect(ids({ source: 'ai' })).toEqual(['a']);
    expect(ids({ source: 'none' })).toEqual(['c']);
  });
});

describe('aiCell and optionLabel', () => {
  it("shows the manual choice when set, else the AI's, and marks the AI's option", () => {
    expect(aiCell(tx({ ai }))).toEqual({ value: 'shopping', changed: false, aiCategory: 'shopping' });
    expect(aiCell(tx({ ai, manual }))).toEqual({ value: 'health', changed: true, aiCategory: 'shopping' });
    expect(aiCell(tx({}))).toEqual({ value: '', changed: false, aiCategory: undefined });
    expect(optionLabel('shopping', 'shopping')).toBe('Shopping (AI)');
    expect(optionLabel('health', 'shopping')).toBe('Health');
  });
});

describe('newRuleId and ruleFromTransaction', () => {
  it('makes an id no existing rule has', () => {
    const answers = ['aaaaaaaa-1', 'bbbbbbbb-2'];
    expect(newRuleId([rule({ id: 'r-aaaaaaaa' })], () => answers.shift()!)).toBe('r-bbbbbbbb');
  });

  it("builds a contains rule from the row's description and chosen category", () => {
    expect(ruleFromTransaction(tx({ ai, manual }), [])).toMatchObject({ pattern: 'שופרסל דיל', matchType: 'contains', category: 'health' });
    expect(ruleFromTransaction(tx({}), [])).toMatchObject({ category: 'other' });
  });
});

describe('diffRules', () => {
  it('counts added, removed and changed rules by id', () => {
    const live = [rule({ id: 'a' }), rule({ id: 'b' })];
    const draft = [rule({ id: 'a', category: 'shopping' }), rule({ id: 'c' })];
    expect(diffRules(live, draft)).toEqual({ added: 1, removed: 1, changed: 1 });
  });
});

describe('wouldChange', () => {
  it('lists rows whose shown category or source would change, never manual ones', () => {
    const rows = [
      tx({ id: 'ai-to-rule', ai, classification: shownBy('ai', 'shopping') }),
      tx({ id: 'same-rule', classification: shownBy('rule') }),
      tx({ id: 'manual', manual, classification: shownBy('manual', 'health') }),
      tx({ id: 'loses-rule', description: 'Wolt', classification: shownBy('rule') })
    ];
    expect(wouldChange(rows, [rule({})]).map((row) => row.id)).toEqual(['ai-to-rule', 'loses-rule']);
  });
});

describe('chunk', () => {
  it('splits into parts of at most the size, in order', () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
    expect(chunk([], 2)).toEqual([]);
  });
});

describe('describeAiRun', () => {
  it('names the model and only the problems that happened', () => {
    expect(describeAiRun({ model: 'gemini-x', categorized: 80, missing: 0, failed: 0, notFound: 0 })).toBe('gemini-x categorized 80.');
    expect(describeAiRun({ model: 'gemini-x', categorized: 70, missing: 2, failed: 25, notFound: 1 })).toBe(
      'gemini-x categorized 70; 2 got no answer, 25 failed (model call error; try again), 1 no longer exist.'
    );
  });
});
