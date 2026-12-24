// Memo conditions (ADR-018) in the Edit rules dialog, the Rules tab and the categories table.
import { describe, expect, it } from 'vitest';
import type { CategoryDef, NameEntry } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';
import { categoryRows } from './categories-view.js';
import {
  countWrites,
  describeMemoRules,
  draftProblem,
  editsFrom,
  EMPTY_MEMO_RULE,
  EMPTY_RULE_FILTERS,
  filterRuleLines,
  initialDraft,
  mapLines,
  ruleChanged,
  ruleLines,
  updateDraft,
  type NameMap,
  type RuleDraft
} from './rules-view.js';

const CATEGORIES: CategoryDef[] = [
  { id: 'shopping', label: 'Shopping', description: '', subCategories: [] },
  { id: 'subscriptions', label: 'Subscriptions', description: '', subCategories: [{ id: 'Music', label: 'Music' }] }
];
const PAYPAL: NameEntry = {
  category: 'shopping',
  subCategory: null,
  byUser: true,
  memoRules: [{ contains: 'spotify', category: 'subscriptions', subCategory: 'Music' }]
};
const names: NameMap = { paypal: PAYPAL, wolt: { category: 'shopping', subCategory: null } };
const tx = (id: string, description: string, memo: string): HomeTransaction =>
  ({ id, description, memo, accountId: 'cal_1' }) as HomeTransaction;
const all = [tx('a', 'PayPal', 'Spotify AB'), tx('b', 'PayPal', 'eBay'), tx('c', 'Wolt', '')];

describe('drafts with memo conditions', () => {
  const [paypal] = ruleLines([all[0]], all, names);

  it('open with the name memo conditions, and count as unchanged', () => {
    const draft = initialDraft(PAYPAL);
    expect(draft.memoRules).toEqual([{ contains: 'spotify', category: 'subscriptions', subCategory: 'Music' }]);
    expect(ruleChanged(paypal, draft)).toBe(false);
    expect(initialDraft({ category: 'shopping', subCategory: null })).not.toHaveProperty('memoRules');
  });

  it('send all the conditions with the rule once one changed, and each transaction follows its memo', () => {
    const draft = updateDraft(initialDraft(PAYPAL), {
      memoRules: [...initialDraft(PAYPAL).memoRules!, { contains: ' ebay ', category: 'shopping', subCategory: '' }]
    });
    expect(ruleChanged(paypal, draft)).toBe(true);
    const edits = editsFrom([paypal], new Map([['paypal', draft]]));
    expect(edits[0].change).toEqual({
      category: 'shopping',
      subCategory: null,
      memoRules: [
        { contains: 'spotify', category: 'subscriptions', subCategory: 'Music' },
        { contains: 'ebay', category: 'shopping', subCategory: null }
      ]
    });
    // a: Spotify was already its category, but the rule now marks it as a rule; b: eBay; c is not PayPal.
    expect(countWrites(all, edits, new Set())).toBe(2);
  });

  it('send amount bounds as numbers, open ones left out, and open again with them as typed', () => {
    const draft: RuleDraft = {
      ...initialDraft(PAYPAL),
      memoRules: [{ contains: '', minAmount: '1,000', maxAmount: ' ', category: 'shopping', subCategory: '' }]
    };
    const change = editsFrom([paypal], new Map([['paypal', draft]]))[0].change;
    expect(change).toMatchObject({ memoRules: [{ contains: '', minAmount: 1000, category: 'shopping', subCategory: null }] });
    expect('memoRules' in change && change.memoRules?.[0]).not.toHaveProperty('maxAmount');
    expect(initialDraft({ askEachTime: true, memoRules: [{ contains: '', minAmount: 1000, maxAmount: 1000, category: 'shopping', subCategory: null }] }).memoRules).toEqual([
      { contains: '', minAmount: '1000', maxAmount: '1000', category: 'shopping', subCategory: '' }
    ]);
  });

  it('leave out a condition still empty, and send no conditions field when none are left', () => {
    const draft: RuleDraft = { ...initialDraft(PAYPAL), memoRules: [EMPTY_MEMO_RULE] };
    expect(editsFrom([paypal], new Map([['paypal', draft]]))[0].change).toEqual({ category: 'shopping', subCategory: null });
  });
});

describe('draftProblem', () => {
  it('asks for a category and text or an amount in each condition', () => {
    const needs = 'needs a category and memo text, an amount, or both';
    expect(draftProblem({ ...initialDraft(PAYPAL), memoRules: [{ ...EMPTY_MEMO_RULE, contains: 'spotify' }] })).toContain(needs);
    expect(draftProblem({ ...initialDraft(PAYPAL), memoRules: [{ ...EMPTY_MEMO_RULE, category: 'shopping' }] })).toContain(needs);
    expect(draftProblem(initialDraft(PAYPAL))).toBeUndefined();
    expect(draftProblem({ ...initialDraft(PAYPAL), memoRules: [{ ...EMPTY_MEMO_RULE, contains: ' , ', category: 'shopping' }] })).toContain(needs);
    expect(draftProblem({ ...initialDraft(PAYPAL), memoRules: [{ ...EMPTY_MEMO_RULE, minAmount: '1000', category: 'shopping' }] })).toBeUndefined();
  });

  it('asks for amounts that are numbers, in order', () => {
    const rule = { ...EMPTY_MEMO_RULE, category: 'shopping' as const };
    expect(draftProblem({ ...initialDraft(PAYPAL), memoRules: [{ ...rule, minAmount: '12a' }] })).toBe("A condition's amount must be a number.");
    expect(draftProblem({ ...initialDraft(PAYPAL), memoRules: [{ ...rule, minAmount: '800', maxAmount: '500' }] })).toBe(
      "A condition's amount range starts above its end."
    );
  });

  it('asks for the name own rule when it has none yet', () => {
    const draft: RuleDraft = { ...initialDraft(undefined), memoRules: [{ contains: 'x', category: 'shopping', subCategory: '' }] };
    expect(draftProblem(draft)).toContain('Pick a rule for the name too');
  });

  it('finds nothing to fix in a line being removed', () => {
    expect(draftProblem({ ...initialDraft(PAYPAL), choice: 'remove', memoRules: [{ ...EMPTY_MEMO_RULE, contains: 'x' }] })).toBeUndefined();
  });
});

describe('the Rules tab with memo conditions', () => {
  const lines = mapLines(names, all);

  it('describes each condition, with its amount range', () => {
    const conditions = (memoRules: NonNullable<NameEntry['memoRules']>) => describeMemoRules({ askEachTime: true, memoRules }, CATEGORIES);
    expect(conditions([{ contains: '', minAmount: 1000, maxAmount: 1000, category: 'shopping', subCategory: null }])).toEqual(['Amount 1,000 → Shopping']);
    expect(conditions([{ contains: 'yossi', minAmount: 500, maxAmount: 800, category: 'shopping', subCategory: null }])).toEqual([
      'Memo has "yossi" and amount 500 to 800 → Shopping'
    ]);
    expect(conditions([{ contains: '', minAmount: 1500, category: 'shopping', subCategory: null }])).toEqual(['Amount from 1,500 → Shopping']);
    expect(conditions([{ contains: '', maxAmount: -100, category: 'shopping', subCategory: null }])).toEqual(['Amount up to -100 → Shopping']);
  });

  it('describes each memo condition', () => {
    expect(describeMemoRules(PAYPAL, CATEGORIES)).toEqual(['Memo has "spotify" → Subscriptions · Music']);
    expect(describeMemoRules(undefined, CATEGORIES)).toEqual([]);
    expect(describeMemoRules({ askEachTime: true, memoRules: [{ contains: 'dana, yossi', category: 'shopping', subCategory: null }] }, CATEGORIES)).toEqual([
      'Memo has "dana" or "yossi" → Shopping'
    ]);
  });

  it('finds a name by a condition text, or by a category only a condition leads to', () => {
    expect(filterRuleLines(lines, { ...EMPTY_RULE_FILTERS, text: 'SPOT' }).map((line) => line.name)).toEqual(['paypal']);
    expect(filterRuleLines(lines, { ...EMPTY_RULE_FILTERS, rule: 'subscriptions', subCategory: 'Music' }).map((line) => line.name)).toEqual(['paypal']);
  });
});

describe('categoryRows with memo conditions', () => {
  it('counts a rule once in each category and sub-category it leads to', () => {
    const rows = categoryRows({ categories: CATEGORIES }, { ...names, bit: { ...PAYPAL, memoRules: [...PAYPAL.memoRules!, { contains: 'x', category: 'shopping', subCategory: null }] } }, []);
    const shopping = rows.find((row) => row.id === 'shopping')!;
    const subscriptions = rows.find((row) => row.id === 'subscriptions')!;
    expect(shopping.rules).toBe(3);
    expect(subscriptions.rules).toBe(2);
    expect(subscriptions.subCategories.find((sub) => sub.id === 'Music')?.rules).toBe(2);
  });
});
