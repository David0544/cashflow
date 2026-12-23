import { describe, expect, it } from 'vitest';
import type { Classification } from './api.js';
import {
  classificationFor,
  countSources,
  currentClassification,
  isByUser,
  manualClassification,
  mergeAnswers,
  normalizeName,
  planAsNew,
  type NameMap,
  type NamedTransaction
} from './names.js';

const tx = (id: string, description: string, classification?: Classification): NamedTransaction => ({ id, description, classification });
const fromMap = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: false });

describe('normalizeName', () => {
  it('lowercases, trims and collapses whitespace', () => {
    expect(normalizeName('  PayPal  *EBAY ')).toBe('paypal *ebay');
  });
});

describe('classificationFor', () => {
  it('follows a category entry and leaves an ask-each-time one needing a category', () => {
    expect(classificationFor({ category: 'groceries', subCategory: 'Supermarket' })).toEqual({
      category: 'groceries',
      subCategory: 'Supermarket',
      byUser: false
    });
    expect(classificationFor({ askEachTime: true })).toEqual(fromMap(null));
  });
});

describe('manualClassification', () => {
  it('marks the category as set by the user and clears the subcategory', () => {
    expect(manualClassification('travel')).toEqual({ category: 'travel', subCategory: null, byUser: true });
    expect(isByUser(tx('a', 'x', manualClassification('travel')))).toBe(true);
    expect(isByUser(tx('a', 'x', fromMap('travel')))).toBe(false);
  });
});

describe('planAsNew', () => {
  const names: NameMap = { 'שופרסל': { category: 'groceries', subCategory: null }, paypal: { askEachTime: true } };

  it('classifies known names and groups unknown ones by normalized name', () => {
    const { updates, unknown } = planAsNew([tx('a', 'שופרסל '), tx('b', 'Wolt'), tx('c', 'WOLT')], names);
    expect(updates).toEqual([{ id: 'a', classification: fromMap('groceries') }]);
    expect([...unknown.entries()]).toEqual([['wolt', tx('b', 'Wolt')]]);
  });

  it('resets what it is given, including categories set manually, and skips rows already matching', () => {
    const { updates } = planAsNew(
      [tx('a', 'שופרסל', manualClassification('shopping')), tx('b', 'PayPal', manualClassification('travel')), tx('c', 'שופרסל', fromMap('groceries'))],
      names
    );
    expect(updates).toEqual([
      { id: 'a', classification: fromMap('groceries') },
      { id: 'b', classification: fromMap(null) }
    ]);
  });

  it('skips an empty description', () => {
    expect(planAsNew([tx('a', '  ')], names)).toEqual({ updates: [], unknown: new Map() });
  });
});

describe('mergeAnswers', () => {
  it('adds answers only for names still missing', () => {
    const names: NameMap = { wolt: { category: 'restaurants', subCategory: null } };
    const result = mergeAnswers(
      names,
      new Map([
        ['wolt', { category: 'shopping', subCategory: null }],
        ['paypal', { askEachTime: true }]
      ])
    );
    expect(result.names).toEqual({ ...names, paypal: { askEachTime: true } });
    expect(result.added).toEqual(['paypal']);
  });
});

describe('currentClassification', () => {
  it('keeps a classification with byUser and drops one from an earlier design', () => {
    expect(currentClassification(fromMap('groceries'))).toEqual(fromMap('groceries'));
    expect(currentClassification({ category: 'groceries', subCategory: null, source: 'ai', byName: true })).toBeUndefined();
    expect(currentClassification(undefined)).toBeUndefined();
  });
});

describe('countSources', () => {
  const known: NameMap = { wolt: { category: 'restaurants', subCategory: null }, paypal: { askEachTime: true } };
  const after: NameMap = { ...known, 'new shop': { category: 'shopping', subCategory: null }, bit: { askEachTime: true } };
  const named = (id: string, description: string): NamedTransaction => ({ id, description });

  it('counts transactions by where their name came from, and those needing a category', () => {
    const pending = [named('1', 'Wolt'), named('2', 'WOLT '), named('3', 'PayPal'), named('4', 'New shop'), named('5', 'Bit')];
    expect(countSources(pending, known, after)).toEqual({ fromMap: 3, fromAi: 2, needCategory: 2 });
  });

  it('leaves out names still unanswered and empty descriptions', () => {
    expect(countSources([named('1', 'Failed name'), named('2', '  ')], known, after)).toEqual({ fromMap: 0, fromAi: 0, needCategory: 0 });
  });
});
