// Amount conditions (ADR-022): a condition with an amount range, alone or with memo text.
import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import type { NameEntry } from './api.js';
import { parseEditRules } from './logic.js';
import { amountInRange, classificationFor, memoRuleFor, planAsNew, type NamedTransaction } from './names.js';
import { planRuleWrites } from './rules.js';

// A bank transfer name: the loan repaid each month is 1,000 in; Yossi's transfers of
// 500 to 800 are gifts; everything else asks each time.
const TRANSFER: NameEntry = {
  askEachTime: true,
  byUser: true,
  memoRules: [
    { contains: '', minAmount: 1000, maxAmount: 1000, category: 'income', subCategory: null },
    { contains: 'yossi', minAmount: 500, maxAmount: 800, category: 'gifts', subCategory: null }
  ]
};

describe('amountInRange', () => {
  it('compares the size with plain bounds, either direction', () => {
    expect(amountInRange(1000, 1000, 1000)).toBe(true);
    expect(amountInRange(-1000, 1000, 1000)).toBe(true);
    expect(amountInRange(999.99, 1000, undefined)).toBe(false);
    expect(amountInRange(-5, undefined, 10)).toBe(true);
  });

  it('compares signed amounts once a bound is negative', () => {
    expect(amountInRange(-150, -200, -100)).toBe(true);
    expect(amountInRange(150, -200, -100)).toBe(false);
    expect(amountInRange(50, -100, 100)).toBe(true);
  });

  it('is open where a bound is missing', () => {
    expect(amountInRange(123, undefined, undefined)).toBe(true);
  });
});

describe('memoRuleFor with amounts', () => {
  it('matches an amount-only condition whatever the memo', () => {
    expect(memoRuleFor(TRANSFER, '', 1000)?.category).toBe('income');
    expect(memoRuleFor(TRANSFER, 'from dana', -1000)?.category).toBe('income');
    expect(memoRuleFor(TRANSFER, 'from dana', 999)).toBeUndefined();
  });

  it('needs both parts of a condition that has both', () => {
    expect(memoRuleFor(TRANSFER, 'Yossi Cohen', 600)?.category).toBe('gifts');
    expect(memoRuleFor(TRANSFER, 'Yossi Cohen', 900)).toBeUndefined();
    expect(memoRuleFor(TRANSFER, 'dana', 600)).toBeUndefined();
  });

  it('never matches an amount condition without an amount', () => {
    expect(memoRuleFor(TRANSFER, 'yossi', undefined)).toBeUndefined();
  });

  it('never matches a condition with neither part', () => {
    expect(memoRuleFor({ askEachTime: true, memoRules: [{ contains: '', category: 'other', subCategory: null }] }, 'x', 5)).toBeUndefined();
  });
});

describe('categorizing with amount conditions', () => {
  const tx = (id: string, memo: string, signedAmount: number): NamedTransaction => ({ id, description: 'Bank transfer', memo, signedAmount });

  it('gives each transaction the category its amount and memo lead to', () => {
    expect(classificationFor(TRANSFER, '', 1000)).toEqual({ category: 'income', subCategory: null, byUser: false, byRule: true });
    const { updates } = planAsNew([tx('a', 'x', 1000), tx('b', 'yossi', 700), tx('c', 'x', 50)], { 'bank transfer': TRANSFER });
    expect(updates.map((update) => [update.id, update.classification.category])).toEqual([
      ['a', 'income'],
      ['b', 'gifts'],
      ['c', null]
    ]);
  });

  it('applies to history by each transaction amount', () => {
    const writes = planRuleWrites(
      [tx('a', '', 1000), tx('b', '', 20)],
      [{ name: 'bank transfer', change: { askEachTime: true, memoRules: TRANSFER.memoRules }, scope: 'history', overrideManual: false }],
      new Set()
    );
    expect(writes.map((write) => [write.id, write.classification?.category])).toEqual([
      ['a', 'income'],
      ['b', null]
    ]);
  });
});

describe('parseEditRules with amount conditions', () => {
  const request = (memoRules: unknown) => ({
    edits: [{ name: 'bank transfer', change: { askEachTime: true, memoRules }, scope: 'history', overrideManual: false }]
  });
  const changeOf = (memoRules: unknown) => parseEditRules(request(memoRules)).edits[0].change;

  it('keeps an amount-only condition, and leaves open bounds out', () => {
    expect(changeOf([{ contains: '', minAmount: 1000, maxAmount: 1000, category: 'income', subCategory: null }])).toEqual({
      askEachTime: true,
      memoRules: [{ contains: '', minAmount: 1000, maxAmount: 1000, category: 'income', subCategory: null }]
    });
    expect(changeOf([{ contains: 'rent', minAmount: null, maxAmount: -500, category: 'housing', subCategory: null }])).toEqual({
      askEachTime: true,
      memoRules: [{ contains: 'rent', maxAmount: -500, category: 'housing', subCategory: null }]
    });
  });

  it.each([
    ['neither text nor amount', [{ contains: ' ', category: 'income', subCategory: null }]],
    ['an amount that is not a number', [{ contains: '', minAmount: '1000', category: 'income', subCategory: null }]],
    ['an amount too large', [{ contains: '', maxAmount: 2e9, category: 'income', subCategory: null }]],
    ['a range that starts above its end', [{ contains: '', minAmount: 800, maxAmount: 500, category: 'income', subCategory: null }]]
  ])('refuses %s', (_case, memoRules) => {
    expect(() => parseEditRules(request(memoRules))).toThrow(RequestError);
  });
});
