import { describe, expect, it } from 'vitest';
import { applyOperations, normalizeOperations } from './adjust.js';
import type { CategoryRule } from './api.js';

function rule(id: string, pattern: string, category: CategoryRule['category'], matchType: CategoryRule['matchType'] = 'contains'): CategoryRule {
  return { id, pattern, matchType, category, subCategory: null, enabled: true };
}

const rules = [rule('super', 'שופרסל', 'groceries'), rule('pharm', 'סופר פארם', 'shopping'), rule('rx', '^bit', 'transfers_cash', 'regex')];

describe('normalizeOperations', () => {
  it('keeps valid add, change and delete operations, typed and trimmed', () => {
    const { operations, dropped } = normalizeOperations(
      [
        { action: 'add', pattern: ' וולט ', matchType: 'contains', category: 'restaurants', subCategory: 'Delivery', reason: 'Food delivery' },
        { action: 'change', ruleId: 'pharm', category: 'health', reason: 'Pharmacy' },
        { action: 'delete', ruleId: 'rx', reason: 'Bit is mixed' }
      ],
      rules
    );
    expect(dropped).toBe(0);
    expect(operations).toEqual([
      { action: 'add', pattern: 'וולט', matchType: 'contains', category: 'restaurants', subCategory: 'Delivery', reason: 'Food delivery' },
      { action: 'change', ruleId: 'pharm', category: 'health', reason: 'Pharmacy' },
      { action: 'delete', ruleId: 'rx', reason: 'Bit is mixed' }
    ]);
  });

  it('defaults a missing match type to contains and a missing reason', () => {
    const { operations } = normalizeOperations([{ action: 'add', pattern: 'Wolt', category: 'restaurants' }], rules);
    expect(operations[0]).toMatchObject({ matchType: 'contains', reason: 'No reason given', subCategory: null });
  });

  it.each([
    ['an unknown action', { action: 'rename', ruleId: 'super' }],
    ['an unknown category', { action: 'add', pattern: 'x', category: 'food' }],
    ['an empty pattern', { action: 'add', pattern: '  ', category: 'other' }],
    ['an invalid regex', { action: 'add', pattern: '(', matchType: 'regex', category: 'other' }],
    ['a change of an unknown rule', { action: 'change', ruleId: 'ghost', category: 'other' }],
    ['a change that changes nothing', { action: 'change', ruleId: 'super' }],
    ['a change to regex the pattern does not fit', { action: 'change', ruleId: 'super', matchType: 'regex', pattern: '(' }],
    ['a delete of an unknown rule', { action: 'delete', ruleId: 'ghost' }]
  ])('drops %s', (_, op) => {
    expect(normalizeOperations([op], rules)).toEqual({ operations: [], dropped: 1 });
  });

  it('keeps only the first operation on the same rule', () => {
    const { operations, dropped } = normalizeOperations(
      [
        { action: 'change', ruleId: 'super', category: 'shopping' },
        { action: 'delete', ruleId: 'super' }
      ],
      rules
    );
    expect(operations.map((op) => op.action)).toEqual(['change']);
    expect(dropped).toBe(1);
  });
});

describe('applyOperations', () => {
  it('changes in place, removes deleted rules, appends added ones, and records reasons', () => {
    const ids = ['r-new1'];
    const result = applyOperations(
      rules,
      [
        { action: 'change', ruleId: 'pharm', category: 'health', reason: 'Pharmacy' },
        { action: 'delete', ruleId: 'rx', reason: 'Mixed' },
        { action: 'add', pattern: 'וולט', matchType: 'contains', category: 'restaurants', subCategory: null, reason: 'Delivery' }
      ],
      () => ids.shift()!
    );
    expect(result.rules.map((r) => [r.id, r.category])).toEqual([
      ['super', 'groceries'],
      ['pharm', 'health'],
      ['r-new1', 'restaurants']
    ]);
    expect(result.changed).toEqual(new Map([['pharm', 'Pharmacy']]));
    expect(result.added).toEqual(new Map([['r-new1', 'Delivery']]));
    expect(result.deleted).toEqual([{ rule: rules[2], reason: 'Mixed' }]);
  });
});
