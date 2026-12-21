import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { manualCategoryFor, parseApplyRules, parseCategorizeWithAi, parseProposeRuleChanges, parseSetManualCategory } from './logic.js';

const valid = { id: 'r1', pattern: ' שופרסל ', matchType: 'contains', category: 'groceries', subCategory: ' ', enabled: true };

describe('parseApplyRules', () => {
  it('trims patterns and turns an empty subcategory into null', () => {
    expect(parseApplyRules({ rules: [valid], baseVersion: 3 })).toEqual({
      rules: [{ id: 'r1', pattern: 'שופרסל', matchType: 'contains', category: 'groceries', subCategory: null, enabled: true }],
      baseVersion: 3
    });
    expect(parseApplyRules({ rules: [], baseVersion: 0 })).toEqual({ rules: [], baseVersion: 0 });
  });

  it('needs a whole, non-negative base version', () => {
    expect(() => parseApplyRules({ rules: [] })).toThrow(RequestError);
    expect(() => parseApplyRules({ rules: [], baseVersion: -1 })).toThrow(RequestError);
    expect(() => parseApplyRules({ rules: [], baseVersion: 1.5 })).toThrow(RequestError);
  });

  it.each([
    ['a missing list', { baseVersion: 0 }],
    ['a repeated id', { rules: [valid, valid], baseVersion: 0 }],
    ['an empty pattern', { rules: [{ ...valid, pattern: '  ' }], baseVersion: 0 }],
    ['an unknown match type', { rules: [{ ...valid, matchType: 'fuzzy' }], baseVersion: 0 }],
    ['an invalid regex', { rules: [{ ...valid, matchType: 'regex', pattern: '(' }], baseVersion: 0 }],
    ['an unknown category', { rules: [{ ...valid, category: 'food' }], baseVersion: 0 }],
    ['a non-boolean enabled', { rules: [{ ...valid, enabled: 'yes' }], baseVersion: 0 }],
    ['a bad id', { rules: [{ ...valid, id: 'a/b' }], baseVersion: 0 }]
  ])('rejects %s', (_, data) => {
    expect(() => parseApplyRules(data)).toThrow(RequestError);
  });

  it('names the rule by its position', () => {
    expect(() => parseApplyRules({ rules: [valid, { ...valid, id: 'r2', category: 'food' }], baseVersion: 0 })).toThrow('Rule 2');
  });
});

describe('parseSetManualCategory', () => {
  it('accepts a category or null', () => {
    expect(parseSetManualCategory({ transactionId: 't1', category: 'health' })).toEqual({ transactionId: 't1', category: 'health' });
    expect(parseSetManualCategory({ transactionId: 't1', category: null })).toEqual({ transactionId: 't1', category: null });
  });

  it('rejects an unknown category or a bad id', () => {
    expect(() => parseSetManualCategory({ transactionId: 't1', category: 'food' })).toThrow(RequestError);
    expect(() => parseSetManualCategory({ transactionId: 'a/b', category: null })).toThrow(RequestError);
  });
});

describe('manualCategoryFor', () => {
  it("removes the manual category when the AI's own answer is chosen", () => {
    expect(manualCategoryFor('shopping', 'shopping')).toBeNull();
    expect(manualCategoryFor(null, 'shopping')).toBeNull();
    expect(manualCategoryFor('health', 'shopping')).toBe('health');
    expect(manualCategoryFor('health', undefined)).toBe('health');
  });
});

describe('parseCategorizeWithAi', () => {
  it('takes 1 to 100 ids and drops repeats', () => {
    expect(parseCategorizeWithAi({ transactionIds: ['a', 'b', 'a'] })).toEqual(['a', 'b']);
  });

  it('rejects an empty or oversized list and bad ids', () => {
    expect(() => parseCategorizeWithAi({ transactionIds: [] })).toThrow(RequestError);
    expect(() => parseCategorizeWithAi({ transactionIds: Array.from({ length: 101 }, (_, i) => `t${i}`) })).toThrow(RequestError);
    expect(() => parseCategorizeWithAi({ transactionIds: ['a/b'] })).toThrow(RequestError);
    expect(() => parseCategorizeWithAi(undefined)).toThrow(RequestError);
  });
});

describe('parseProposeRuleChanges', () => {
  const mismatch = { description: 'שופרסל דיל', label: 'groceries', labelSource: 'ai', count: 2, ruleId: null };
  const example = { ruleId: 'r1', description: 'שופרסל', label: 'groceries' };

  it('accepts rules, mismatches and examples', () => {
    expect(parseProposeRuleChanges({ rules: [valid], mismatches: [mismatch], examples: [example] })).toMatchObject({
      rules: [{ id: 'r1' }],
      mismatches: [mismatch],
      examples: [example]
    });
  });

  it.each([
    ['no mismatches', { rules: [], mismatches: [], examples: [] }],
    ['a mismatch with an unknown label', { rules: [], mismatches: [{ ...mismatch, label: 'food' }], examples: [] }],
    ['a mismatch with a zero count', { rules: [], mismatches: [{ ...mismatch, count: 0 }], examples: [] }],
    ['an example without a rule id', { rules: [], mismatches: [mismatch], examples: [{ ...example, ruleId: '' }] }],
    ['missing examples', { rules: [], mismatches: [mismatch] }],
    ['invalid rules', { rules: [{ ...valid, category: 'food' }], mismatches: [mismatch], examples: [] }]
  ])('rejects %s', (_, data) => {
    expect(() => parseProposeRuleChanges(data)).toThrow(RequestError);
  });
});
