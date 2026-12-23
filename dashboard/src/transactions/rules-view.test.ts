import { describe, expect, it } from 'vitest';
import type { Classification } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';
import {
  countWrites,
  describeEditRules,
  describeRule,
  EMPTY_RULE_FILTERS,
  editsFrom,
  filterRuleLines,
  initialDraft,
  mapLines,
  ruleChanged,
  ruleLines,
  type NameMap,
  type RuleDraft
} from './rules-view.js';

function tx(id: string, description: string, classification?: Classification): HomeTransaction {
  return { id, description, memo: '', accountId: 'cal_1', classification } as HomeTransaction;
}
const ai = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: false });
const manual = (category: Classification['category']): Classification => ({ category, subCategory: null, byUser: true });

const names: NameMap = { wolt: { category: 'restaurants', subCategory: 'Delivery' }, paypal: { askEachTime: true, byUser: true } };
const all = [
  tx('1', 'Wolt', ai('restaurants')),
  tx('2', 'WOLT ', ai('restaurants')),
  tx('3', 'Wolt', manual('health')),
  tx('4', 'PayPal', ai(null)),
  tx('5', 'New shop'),
  tx('6', '  ')
];

describe('ruleLines', () => {
  it('groups the selected rows by name, with counts in the selection and in history', () => {
    const lines = ruleLines([all[0], all[2], all[3], all[4], all[5]], all, names);
    expect(lines).toEqual([
      { name: 'wolt', sample: 'Wolt', entry: names.wolt, selected: 2, history: 3, manualSelected: 1, manualHistory: 1 },
      { name: 'new shop', sample: 'New shop', entry: undefined, selected: 1, history: 1, manualSelected: 0, manualHistory: 0 },
      { name: 'paypal', sample: 'PayPal', entry: names.paypal, selected: 1, history: 1, manualSelected: 0, manualHistory: 0 }
    ]);
  });
});

describe('editsFrom', () => {
  const lines = ruleLines(all, all, names);
  const drafts = (changes: Record<string, Partial<RuleDraft>>) =>
    new Map(lines.map((line) => [line.name, { ...initialDraft(line.entry), ...changes[line.name] }]));

  it('sends nothing while every line is as it was', () => {
    expect(editsFrom(lines, drafts({}))).toEqual([]);
  });

  it('sends changed rules, and unchanged ones applied to existing transactions', () => {
    const edits = editsFrom(
      lines,
      drafts({ wolt: { choice: 'groceries', subCategory: ' Super ', scope: 'history', overrideManual: true }, paypal: { scope: 'selected' }, 'new shop': { choice: 'remove' } })
    );
    expect(edits).toEqual([
      { name: 'wolt', change: { category: 'groceries', subCategory: 'Super' }, scope: 'history', overrideManual: true },
      { name: 'new shop', change: { remove: true }, scope: 'future', overrideManual: false },
      { name: 'paypal', change: { askEachTime: true }, scope: 'selected', overrideManual: false }
    ]);
  });

  it('sees a changed subcategory as a changed rule', () => {
    const wolt = lines[0];
    expect(ruleChanged(wolt, { ...initialDraft(wolt.entry), subCategory: 'Food' })).toBe(true);
    expect(ruleChanged(wolt, { ...initialDraft(wolt.entry), subCategory: ' Delivery ' })).toBe(false);
  });
});

describe('countWrites', () => {
  it('counts what Apply would write, as the function would', () => {
    const edit = { name: 'wolt', change: { category: 'groceries' as const, subCategory: null }, scope: 'history' as const, overrideManual: false };
    expect(countWrites(all, [edit], new Set())).toBe(2);
    expect(countWrites(all, [{ ...edit, overrideManual: true }], new Set())).toBe(3);
    expect(countWrites(all, [{ ...edit, scope: 'selected' }], new Set(['1']))).toBe(1);
  });
});

describe('describeEditRules', () => {
  it('names the rules saved and the transactions updated', () => {
    expect(describeEditRules({ names: 1, updated: 47 })).toBe('1 rule saved; 47 transactions updated.');
  });
});

describe('mapLines', () => {
  it('lists every name in the map with the bank spelling and its counts; unseen names as stored', () => {
    const lines = mapLines({ ...names, 'old shop': { category: 'shopping', subCategory: null } }, all);
    expect(lines.map(({ name, sample, history, manualHistory }) => ({ name, sample, history, manualHistory }))).toEqual([
      { name: 'wolt', sample: 'Wolt', history: 3, manualHistory: 1 },
      { name: 'paypal', sample: 'PayPal', history: 1, manualHistory: 0 },
      { name: 'old shop', sample: 'old shop', history: 0, manualHistory: 0 }
    ]);
  });
});

describe('describeRule', () => {
  const categories = [
    { id: 'restaurants' as const, label: 'Eating out', description: 'd', subCategories: [{ id: 'Delivery', label: 'Food delivery' }] }
  ];

  it('shows a category with its sub-category, by their labels in the list', () => {
    expect(describeRule(names.wolt, categories)).toBe('Eating out · Food delivery');
  });

  it('falls back to the built-in label, and shows ask each time or not in map', () => {
    expect(describeRule({ category: 'groceries', subCategory: null }, categories)).toBe('Groceries');
    expect(describeRule(names.paypal, categories)).toBe('Ask each time');
    expect(describeRule(undefined, categories)).toBe('Not in map');
  });
});

describe('filterRuleLines', () => {
  const lines = mapLines(names, all);
  const shown = (filters: Partial<typeof EMPTY_RULE_FILTERS>) => filterRuleLines(lines, { ...EMPTY_RULE_FILTERS, ...filters }).map((line) => line.name);

  it('filters by text in the name or description, by who set it, and by rule', () => {
    expect(shown({})).toEqual(['wolt', 'paypal']);
    expect(shown({ text: 'WOL' })).toEqual(['wolt']);
    expect(shown({ setBy: 'user' })).toEqual(['paypal']);
    expect(shown({ setBy: 'ai' })).toEqual(['wolt']);
    expect(shown({ rule: 'ask' })).toEqual(['paypal']);
    expect(shown({ rule: 'restaurants' })).toEqual(['wolt']);
    expect(shown({ rule: 'groceries' })).toEqual([]);
  });
});

