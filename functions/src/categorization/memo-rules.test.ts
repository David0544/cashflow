// Memo conditions on a name's rule (ADR-018), across the places a rule is read: matching,
// categorizing, Edit rules, the sub-category tools and request validation.
import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import type { CategoriesDoc, Classification, NameEntry } from './api.js';
import { planSubCategoryMove, subCategoryUsage, withListedSubCategories } from './categories.js';
import { parseEditRules } from './logic.js';
import { classificationFor, countSources, memoRuleFor, planAsNew, type NameMap, type NamedTransaction } from './names.js';
import { applyRuleEdits, entryFor, planRuleWrites, type RuleEdit } from './rules.js';

const PAYPAL: NameEntry = {
  category: 'shopping',
  subCategory: null,
  byUser: true,
  memoRules: [
    { contains: 'Spotify', category: 'subscriptions', subCategory: 'Music' },
    { contains: 'spotify family', category: 'other', subCategory: null }
  ]
};
const tx = (id: string, memo: string, classification?: Classification): NamedTransaction => ({ id, description: 'PayPal', memo, classification });
const edit = (change: RuleEdit['change'], scope: RuleEdit['scope'] = 'history'): RuleEdit => ({ name: 'paypal', change, scope, overrideManual: false });

describe('memoRuleFor', () => {
  it('finds the first condition whose text the memo contains, ignoring case and spacing', () => {
    expect(memoRuleFor(PAYPAL, '  SPOTIFY   family plan')?.category).toBe('subscriptions');
    expect(memoRuleFor(PAYPAL, 'ebay order')).toBeUndefined();
  });

  it('matches nothing for an empty memo, an entry without conditions, or a condition with no text', () => {
    expect(memoRuleFor(PAYPAL, '')).toBeUndefined();
    expect(memoRuleFor(PAYPAL, undefined)).toBeUndefined();
    expect(memoRuleFor({ category: 'shopping', subCategory: null }, 'spotify')).toBeUndefined();
    expect(memoRuleFor({ askEachTime: true, memoRules: [{ contains: '  ', category: 'shopping', subCategory: null }] }, 'anything')).toBeUndefined();
  });
});

describe('classificationFor with a memo', () => {
  it('takes a matching condition as a rule, else the name its own rule', () => {
    expect(classificationFor(PAYPAL, 'Spotify AB')).toEqual({ category: 'subscriptions', subCategory: 'Music', byUser: false, byRule: true });
    expect(classificationFor(PAYPAL, 'ebay')).toEqual({ category: 'shopping', subCategory: null, byUser: false, byRule: true });
  });

  it('lets a condition categorize an ask-each-time name', () => {
    const bit: NameEntry = { askEachTime: true, memoRules: [{ contains: 'rent', category: 'housing', subCategory: null }] };
    expect(classificationFor(bit, 'Rent December')?.category).toBe('housing');
    expect(classificationFor(bit, 'dinner')?.category).toBeNull();
  });
});

describe('categorizing with memo conditions', () => {
  it('gives each transaction of a name the category its memo leads to, with no AI call', () => {
    const { updates, unknown } = planAsNew([tx('a', 'Spotify'), tx('b', 'ebay')], { paypal: PAYPAL });
    expect(updates.map((update) => [update.id, update.classification.category])).toEqual([
      ['a', 'subscriptions'],
      ['b', 'shopping']
    ]);
    expect(unknown.size).toBe(0);
  });

  it('does not count an ask-each-time transaction a condition categorized as needing a category', () => {
    const names: NameMap = { paypal: { askEachTime: true, memoRules: [{ contains: 'spotify', category: 'subscriptions', subCategory: null }] } };
    expect(countSources([tx('a', 'Spotify'), tx('b', 'ebay')], names, names)).toEqual({ fromMap: 2, fromAi: 0, needCategory: 1 });
  });
});

describe('Edit rules with memo conditions', () => {
  const rules = PAYPAL.memoRules!;

  it('stores the conditions with the rule, and none as no field (Firestore refuses undefined)', () => {
    expect(entryFor({ category: 'shopping', subCategory: null, memoRules: rules })).toEqual(PAYPAL);
    expect(entryFor({ askEachTime: true, memoRules: [] })).toEqual({ askEachTime: true, byUser: true });
    expect(applyRuleEdits({ paypal: PAYPAL }, [edit({ category: 'shopping', subCategory: null })]).paypal).not.toHaveProperty('memoRules');
  });

  it('writes each transaction of the name as its memo leads', () => {
    const writes = planRuleWrites([tx('a', 'Spotify'), tx('b', 'ebay')], [edit({ category: 'shopping', subCategory: null, memoRules: rules })], new Set());
    expect(writes.map((write) => [write.id, write.classification?.category])).toEqual([
      ['a', 'subscriptions'],
      ['b', 'shopping']
    ]);
  });
});

describe('sub-category tools with memo conditions', () => {
  const names: NameMap = { paypal: PAYPAL, wolt: { category: 'restaurants', subCategory: 'Delivery' } };

  it('count a rule that uses the sub-category only in a condition', () => {
    expect(subCategoryUsage(names, [], 'subscriptions', 'Music')).toEqual({ rules: 1, transactions: 0 });
  });

  it('move the sub-category inside conditions too, and leave the rest of the entry', () => {
    const plan = planSubCategoryMove(names, [], { category: 'subscriptions', from: 'Music', to: 'Streaming' });
    expect(plan.rules).toBe(1);
    expect(plan.names.paypal).toEqual({ ...PAYPAL, memoRules: [{ ...PAYPAL.memoRules![0], subCategory: 'Streaming' }, PAYPAL.memoRules![1]] });
    expect(plan.names.wolt).toBe(names.wolt);
  });

  it('turn a condition sub-category into its listed id, and refuse one not listed', () => {
    const list: CategoriesDoc = {
      categories: [
        { id: 'shopping', label: 'Shopping', description: '', subCategories: [] },
        { id: 'subscriptions', label: 'Subscriptions', description: '', subCategories: [{ id: 'Music', label: 'Music' }] }
      ]
    };
    const listed = withListedSubCategories(list.categories, [
      edit({ askEachTime: true, memoRules: [{ contains: 'spotify', category: 'subscriptions', subCategory: 'music' }] })
    ]);
    expect(listed[0].change).toEqual({ askEachTime: true, memoRules: [{ contains: 'spotify', category: 'subscriptions', subCategory: 'Music' }] });
    expect(() =>
      withListedSubCategories(list.categories, [edit({ askEachTime: true, memoRules: [{ contains: 'x', category: 'subscriptions', subCategory: 'Video' }] })])
    ).toThrow(RequestError);
  });
});

describe('parseEditRules with memo conditions', () => {
  const request = (memoRules: unknown) => ({
    edits: [{ name: 'paypal', change: { category: 'shopping', subCategory: null, memoRules }, scope: 'history', overrideManual: false }]
  });

  it('keeps valid conditions with their text tidied, and drops an empty list', () => {
    expect(parseEditRules(request([{ contains: '  Spotify   AB ', category: 'subscriptions', subCategory: ' Music ' }])).edits[0].change).toEqual({
      category: 'shopping',
      subCategory: null,
      memoRules: [{ contains: 'Spotify AB', category: 'subscriptions', subCategory: 'Music' }]
    });
    expect(parseEditRules(request([])).edits[0].change).toEqual({ category: 'shopping', subCategory: null });
  });

  it.each([
    ['not a list', 'spotify'],
    ['a condition without text', [{ contains: '  ', category: 'shopping', subCategory: null }]],
    ['a condition with a category that is not an id', [{ contains: 'spotify', category: 'live music', subCategory: null }]],
    ['text too long', [{ contains: 'x'.repeat(101), category: 'shopping', subCategory: null }]],
    ['too many conditions', Array.from({ length: 21 }, (_, i) => ({ contains: `x${i}`, category: 'shopping', subCategory: null }))]
  ])('refuses %s', (_case, memoRules) => {
    expect(() => parseEditRules(request(memoRules))).toThrow(RequestError);
  });
});
