import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import type { Classification } from './api.js';
import {
  classificationFor,
  currentClassification,
  mergeAnswers,
  normalizeName,
  planAsNew,
  planSetCategory,
  planSetAskEachTime,
  type NameMap,
  type NamedTransaction
} from './names.js';

const tx = (id: string, description: string, classification?: Classification): NamedTransaction => ({ id, description, classification });
const byName = (category: Classification['category'], source: Classification['source'] = 'ai'): Classification => ({
  category,
  subCategory: null,
  source,
  byName: true
});
const own = (category: Classification['category']): Classification => ({ category, subCategory: null, source: 'admin', byName: false });

describe('normalizeName', () => {
  it('lowercases, trims and collapses whitespace', () => {
    expect(normalizeName('  PayPal  *EBAY ')).toBe('paypal *ebay');
  });
});

describe('classificationFor', () => {
  it('follows a normal entry and leaves an ask-each-time one needing a category', () => {
    expect(classificationFor({ category: 'groceries', subCategory: 'Supermarket', source: 'ai' })).toEqual({
      category: 'groceries',
      subCategory: 'Supermarket',
      source: 'ai',
      byName: true
    });
    expect(classificationFor({ askEachTime: true, source: 'ai' })).toEqual({ category: null, subCategory: null, source: 'ai', byName: false });
  });
});

describe('planAsNew', () => {
  const names: NameMap = { 'שופרסל': { category: 'groceries', subCategory: null, source: 'ai' }, paypal: { askEachTime: true, source: 'admin' } };

  it('classifies known names and groups unknown ones by normalized name', () => {
    const { updates, unknown } = planAsNew([tx('a', 'שופרסל '), tx('b', 'Wolt'), tx('c', 'WOLT')], names);
    expect(updates).toEqual([{ id: 'a', classification: byName('groceries') }]);
    expect([...unknown.entries()]).toEqual([['wolt', tx('b', 'Wolt')]]);
  });

  it('replaces a category that no longer matches the map, including one set by hand', () => {
    const { updates } = planAsNew([tx('a', 'שופרסל', own('shopping')), tx('b', 'PayPal', own('travel')), tx('c', 'שופרסל', byName('groceries'))], names);
    expect(updates).toEqual([
      { id: 'a', classification: byName('groceries') },
      { id: 'b', classification: { category: null, subCategory: null, source: 'admin', byName: false } }
    ]);
  });

  it('skips an empty description', () => {
    expect(planAsNew([tx('a', '  ')], names)).toEqual({ updates: [], unknown: new Map() });
  });
});

describe('mergeAnswers', () => {
  it('adds answers as ai entries only for names still missing', () => {
    const names: NameMap = { wolt: { category: 'restaurants', subCategory: null, source: 'admin' } };
    const result = mergeAnswers(
      names,
      new Map([
        ['wolt', { category: 'shopping', subCategory: null }],
        ['paypal', { askEachTime: true }]
      ])
    );
    expect(result.names).toEqual({ ...names, paypal: { askEachTime: true, source: 'ai' } });
    expect(result.added).toEqual(['paypal']);
  });
});

describe('planSetCategory', () => {
  const names: NameMap = { wolt: { category: 'shopping', subCategory: 'Online', source: 'ai' }, paypal: { askEachTime: true, source: 'ai' } };

  it('on a normal name, sets the entry and every transaction that follows it', () => {
    const plan = planSetCategory(names, [tx('a', 'Wolt', byName('shopping')), tx('b', 'wolt', own('travel')), tx('c', 'Wolt'), tx('d', 'Other')], 'a', 'restaurants');
    expect(plan.entry).toEqual({ category: 'restaurants', subCategory: null, source: 'admin' });
    expect(plan.updates.map((u) => u.id)).toEqual(['a', 'c']);
    expect(plan.updates[0].classification).toEqual(byName('restaurants', 'admin'));
  });

  it('on an ask-each-time name, sets that transaction alone', () => {
    const plan = planSetCategory(names, [tx('a', 'PayPal', own(null)), tx('b', 'PayPal', own(null))], 'a', 'subscriptions');
    expect(plan.entry).toBeUndefined();
    expect(plan.updates).toEqual([{ id: 'a', classification: own('subscriptions') }]);
  });

  it('refuses a transaction that does not exist', () => {
    expect(() => planSetCategory(names, [], 'x', 'other')).toThrow(RequestError);
  });
});

describe('planSetAskEachTime', () => {
  const normal: NameMap = { paypal: { category: 'shopping', subCategory: null, source: 'ai' } };
  const manual: NameMap = { paypal: { askEachTime: true, source: 'admin' } };
  const needs: Classification = { category: null, subCategory: null, source: 'admin', byName: false };

  it('on with all: every transaction of the name needs a category', () => {
    const plan = planSetAskEachTime(normal, [tx('a', 'PayPal', byName('shopping')), tx('b', 'paypal', byName('shopping'))], 'a', true, 'all');
    expect(plan.entry).toEqual({ askEachTime: true, source: 'admin' });
    expect(plan.updates).toEqual([
      { id: 'a', classification: needs },
      { id: 'b', classification: needs }
    ]);
  });

  it('on from now: past categories become their own; unclassified ones need a category', () => {
    const plan = planSetAskEachTime(normal, [tx('a', 'PayPal', byName('shopping')), tx('b', 'PayPal')], 'a', true, 'fromNow');
    expect(plan.updates).toEqual([
      { id: 'a', classification: { ...byName('shopping'), byName: false } },
      { id: 'b', classification: needs }
    ]);
  });

  it('off with all: the row category goes to every transaction of the name', () => {
    const plan = planSetAskEachTime(manual, [tx('a', 'PayPal', own('subscriptions')), tx('b', 'PayPal', own('travel'))], 'a', false, 'all');
    expect(plan.entry).toEqual({ category: 'subscriptions', subCategory: null, source: 'admin' });
    expect(plan.updates.map((u) => u.id)).toEqual(['a', 'b']);
    expect(plan.updates[1].classification).toEqual(byName('subscriptions', 'admin'));
  });

  it('off from now: only transactions still needing a category get it', () => {
    const plan = planSetAskEachTime(manual, [tx('a', 'PayPal', own('subscriptions')), tx('b', 'PayPal', own('travel')), tx('c', 'PayPal', needs)], 'a', false, 'fromNow');
    expect(plan.updates).toEqual([{ id: 'c', classification: byName('subscriptions', 'admin') }]);
  });

  it('off needs a category on the row first', () => {
    expect(() => planSetAskEachTime(manual, [tx('a', 'PayPal', needs)], 'a', false, 'all')).toThrow(RequestError);
  });

  it('changes nothing when the name is already in that state', () => {
    expect(planSetAskEachTime(manual, [tx('a', 'PayPal', needs)], 'a', true, 'all')).toEqual({ name: 'paypal', updates: [] });
  });
});

describe('currentClassification', () => {
  it('keeps a classification with byName and drops a rules-era one', () => {
    expect(currentClassification(byName('groceries'))).toEqual(byName('groceries'));
    expect(currentClassification({ category: 'groceries', subCategory: null, source: 'rule', ruleId: 'r', ruleSetVersion: 1, atIso: 'x' })).toBeUndefined();
    expect(currentClassification(undefined)).toBeUndefined();
  });
});
