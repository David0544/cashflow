import { describe, expect, it } from 'vitest';
import type { CategoryRule } from './api.js';
import { compileRules, deriveClassification, matchRule, normalizeDescription, sameClassification } from './rules.js';

function rule(overrides: Partial<CategoryRule>): CategoryRule {
  return { id: 'r', pattern: 'x', matchType: 'contains', category: 'other', subCategory: null, enabled: true, ...overrides };
}

const rules = compileRules([
  rule({ id: 'super', pattern: 'שופרסל', category: 'groceries', subCategory: 'Supermarket' }),
  rule({ id: 'super-online', pattern: 'שופרסל אונליין', category: 'shopping' }),
  rule({ id: 'netflix', pattern: '  NETFLIX.COM ', matchType: 'exact', category: 'subscriptions' }),
  rule({ id: 'bit', pattern: '^bit\\b', matchType: 'regex', category: 'transfers_cash' }),
  rule({ id: 'off', pattern: 'פז', category: 'transport', enabled: false }),
  rule({ id: 'broken', pattern: '(', matchType: 'regex' })
]);

describe('normalizeDescription', () => {
  it('lowercases, trims and collapses whitespace', () => {
    expect(normalizeDescription('  Netflix.COM   Ltd ')).toBe('netflix.com ltd');
  });
});

describe('matchRule', () => {
  it('prefers exact, then the longest contains, then regex', () => {
    expect(matchRule(rules, 'netflix.com')?.id).toBe('netflix');
    expect(matchRule(rules, 'שופרסל דיל כפר סבא')?.id).toBe('super');
    expect(matchRule(rules, 'שופרסל  אונליין')?.id).toBe('super-online');
    expect(matchRule(rules, 'BIT payment')?.id).toBe('bit');
  });

  it('skips disabled rules and invalid regexes, and returns null without a match', () => {
    expect(matchRule(rules, 'פז רעננה')).toBeNull();
    expect(matchRule(rules, '(')).toBeNull();
  });

  it('lets an exact rule beat a contains rule on the same text', () => {
    const compiled = compileRules([
      rule({ id: 'contains', pattern: 'wolt' }),
      rule({ id: 'exact', pattern: 'wolt', matchType: 'exact' })
    ]);
    expect(matchRule(compiled, 'Wolt')?.id).toBe('exact');
  });
});

describe('deriveClassification', () => {
  const ai = { category: 'shopping' as const, subCategory: 'Online' };
  const manual = { category: 'health' as const, setBy: 'u1', setAtIso: '2026-12-21T00:00:00.000Z' };

  it('uses manual over rule over AI', () => {
    expect(deriveClassification({ description: 'שופרסל', manual, ai }, rules, 3)).toEqual({
      category: 'health',
      subCategory: null,
      source: 'manual',
      ruleId: null,
      ruleSetVersion: null
    });
    expect(deriveClassification({ description: 'שופרסל', ai }, rules, 3)).toEqual({
      category: 'groceries',
      subCategory: 'Supermarket',
      source: 'rule',
      ruleId: 'super',
      ruleSetVersion: 3
    });
    expect(deriveClassification({ description: 'Amazon', ai }, rules, 3)).toEqual({
      category: 'shopping',
      subCategory: 'Online',
      source: 'ai',
      ruleId: null,
      ruleSetVersion: null
    });
    expect(deriveClassification({ description: 'Amazon' }, rules, 3)).toBeNull();
  });
});

describe('sameClassification', () => {
  it('compares content and ignores the time', () => {
    const derived = { category: 'groceries' as const, subCategory: null, source: 'rule' as const, ruleId: 'a', ruleSetVersion: 1 };
    expect(sameClassification({ ...derived, atIso: 'any' }, derived)).toBe(true);
    expect(sameClassification({ ...derived, ruleSetVersion: 2, atIso: 'any' }, derived)).toBe(false);
    expect(sameClassification(undefined, null)).toBe(true);
    expect(sameClassification(undefined, derived)).toBe(false);
  });
});
