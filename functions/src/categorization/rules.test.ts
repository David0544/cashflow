import { describe, expect, it } from 'vitest';
import type { Classification } from './api.js';
import type { NameMap, NamedTransaction } from './names.js';
import { applyRuleEdits, planRuleWrites, type RuleEdit } from './rules.js';

const ai = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: false });
const manual = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: true });
const tx = (id: string, description: string, classification?: Classification): NamedTransaction => ({ id, description, classification });
const edit = (name: string, change: RuleEdit['change'], scope: RuleEdit['scope'], overrideManual = false): RuleEdit => ({ name, change, scope, overrideManual });

describe('applyRuleEdits', () => {
  const names: NameMap = { wolt: { category: 'restaurants', subCategory: 'Delivery' }, paypal: { askEachTime: true } };

  it('sets entries as set by an admin, and removes names', () => {
    const next = applyRuleEdits(names, [
      edit('wolt', { category: 'groceries', subCategory: 'Delivery' }, 'future'),
      edit('paypal', { remove: true }, 'future'),
      edit('bit', { askEachTime: true }, 'future')
    ]);
    expect(next).toEqual({
      wolt: { category: 'groceries', subCategory: 'Delivery', byUser: true },
      bit: { askEachTime: true, byUser: true }
    });
    expect(names.paypal).toEqual({ askEachTime: true });
  });
});

describe('planRuleWrites', () => {
  const rows = [
    tx('1', 'Wolt', ai('restaurants')),
    tx('2', 'WOLT', ai('restaurants')),
    tx('3', 'Wolt', manual('health')),
    tx('4', 'PayPal', ai(null)),
    tx('5', 'Other', ai('shopping'))
  ];
  const toGroceries = { category: 'groceries' as const, subCategory: null };
  const rule = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: false, byRule: true });

  it('writes nothing for future only', () => {
    expect(planRuleWrites(rows, [edit('wolt', toGroceries, 'future')], new Set(['1']))).toEqual([]);
  });

  it('writes the selected rows of the name, or all of them, as a rule', () => {
    expect(planRuleWrites(rows, [edit('wolt', toGroceries, 'selected')], new Set(['1', '5']))).toEqual([{ id: '1', classification: rule('groceries') }]);
    expect(planRuleWrites(rows, [edit('wolt', toGroceries, 'history')], new Set())).toEqual([
      { id: '1', classification: rule('groceries') },
      { id: '2', classification: rule('groceries') }
    ]);
  });

  it('overrides rows set manually only when asked', () => {
    const writes = planRuleWrites(rows, [edit('wolt', toGroceries, 'history', true)], new Set());
    expect(writes.map((write) => write.id)).toEqual(['1', '2', '3']);
  });

  it('removes the classification of a removed name, and makes ask-each-time rows need a category', () => {
    expect(planRuleWrites(rows, [edit('wolt', { remove: true }, 'history')], new Set())).toEqual([
      { id: '1', classification: null },
      { id: '2', classification: null }
    ]);
    expect(planRuleWrites(rows, [edit('paypal', { askEachTime: true }, 'history')], new Set())).toEqual([{ id: '4', classification: rule(null) }]);
  });

  it('skips rows already as the change leaves them', () => {
    const done = [tx('1', 'Wolt', rule('groceries')), tx('2', 'Wolt')];
    expect(planRuleWrites(done, [edit('wolt', toGroceries, 'history')], new Set())).toEqual([{ id: '2', classification: rule('groceries') }]);
    expect(planRuleWrites([tx('2', 'Wolt')], [edit('wolt', { remove: true }, 'history')], new Set())).toEqual([]);
  });
});
