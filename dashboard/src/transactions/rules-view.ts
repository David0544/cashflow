// Pure rules for the "Edit rules" dialog (ADR-015): the names the selected rows hold, each
// line's draft, and the edits Apply sends. No Firebase or React imports; tested in Node.
import type { Category, MemoRule, NameEntry } from '../../../functions/src/categorization/api.js';
import { isAskEachTime, isByUser, normalizeName, tidyMemoText, type NameMap } from '../../../functions/src/categorization/names.js';
import { planRuleWrites, type RuleChange, type RuleEdit, type RuleScope } from '../../../functions/src/categorization/rules.js';
import { plural } from '../format.js';
import type { CategoryDef } from '../../../functions/src/categorization/api.js';
import { categoryLabel, type HomeTransaction } from '../home/home-view.js';
import { NO_SUB_CATEGORY, subCategoryLabel } from './categories-view.js';
import { parseAmountBound } from './transactions-view.js';

export type { NameMap, RuleEdit, RuleScope };

/** One name among the selected rows, with what it holds now and how far a change can reach. */
export interface RuleLine {
  /** The normalized name: the map key. */
  name: string;
  /** A description of the name as the bank wrote it, for display. */
  sample: string;
  /** The map's entry now; undefined when the name is not in the map. */
  entry?: NameEntry;
  /** Transactions of the name: selected, and in all history; and of those, set manually. */
  selected: number;
  history: number;
  manualSelected: number;
  manualHistory: number;
}

const emptyLine = (name: string, sample: string, names: NameMap): RuleLine => ({
  name,
  sample,
  entry: names[name],
  selected: 0,
  history: 0,
  manualSelected: 0,
  manualHistory: 0
});

/** Counts each line's transactions in all history, takes a sample description, and sorts: most transactions first. */
function countHistory(lines: Map<string, RuleLine>, all: readonly HomeTransaction[]): RuleLine[] {
  for (const tx of all) {
    const line = lines.get(normalizeName(tx.description));
    if (line) {
      line.history += 1;
      line.manualHistory += isByUser(tx) ? 1 : 0;
      // A map name is lowercase; the bank's own spelling reads better.
      if (line.sample === line.name) {
        line.sample = tx.description.trim();
      }
    }
  }
  return [...lines.values()].sort((a, b) => b.history - a.history || a.name.localeCompare(b.name));
}

/** The selected rows' names, most transactions first; rows with an empty description have none. */
export function ruleLines(selected: readonly HomeTransaction[], all: readonly HomeTransaction[], names: NameMap): RuleLine[] {
  const lines = new Map<string, RuleLine>();
  for (const tx of selected) {
    const name = normalizeName(tx.description);
    if (name === '') {
      continue;
    }
    const line = lines.get(name) ?? emptyLine(name, tx.description.trim(), names);
    line.selected += 1;
    line.manualSelected += isByUser(tx) ? 1 : 0;
    lines.set(name, line);
  }
  return countHistory(lines, all);
}

/** Every name in the map, for the Rules tab; a name no transaction has any more shows as stored. */
export function mapLines(names: NameMap, all: readonly HomeTransaction[]): RuleLine[] {
  return countHistory(new Map(Object.keys(names).map((name) => [name, emptyLine(name, name, names)])), all);
}

/** A rule as text, e.g. "Groceries · Supermarket", "Ask each time", or "Not in map". */
export function describeRule(entry: NameEntry | undefined, categories: readonly CategoryDef[]): string {
  if (!entry) {
    return 'Not in map';
  }
  if (isAskEachTime(entry)) {
    return 'Ask each time';
  }
  return categoryText(entry, categories);
}

/** "Category · Sub-category", or the category alone. */
function categoryText(value: { category: Category; subCategory: string | null }, categories: readonly CategoryDef[]): string {
  const label = categoryLabel(value.category, categories);
  return value.subCategory ? `${label} · ${subCategoryLabel(categories, value.category, value.subCategory)}` : label;
}

const amountText = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 });

/** A condition's amount range as text, e.g. "amount 1,000", "amount 500 to 800", "amount from 500"; '' when open. */
function describeAmount({ minAmount: min, maxAmount: max }: MemoRule): string {
  if (min !== undefined && max !== undefined) {
    return min === max ? `amount ${amountText(min)}` : `amount ${amountText(min)} to ${amountText(max)}`;
  }
  return min !== undefined ? `amount from ${amountText(min)}` : max !== undefined ? `amount up to ${amountText(max)}` : '';
}

/**
 * A name's conditions as text, in order (ADR-018, ADR-022), e.g.
 * 'Memo has "spotify" or "deezer" → Subscriptions · Music', 'Amount 1,000 → Income',
 * 'Memo has "yossi" and amount 500 to 800 → Gifts'.
 */
export function describeMemoRules(entry: NameEntry | undefined, categories: readonly CategoryDef[]): string[] {
  return (entry?.memoRules ?? []).map((rule) => {
    const texts = tidyMemoText(rule.contains)
      .split(', ')
      .filter((text) => text !== '')
      .map((text) => `"${text}"`)
      .join(' or ');
    const parts = [texts && `memo has ${texts}`, describeAmount(rule)].filter((part) => part !== '').join(' and ');
    return `${parts.charAt(0).toUpperCase()}${parts.slice(1)} → ${categoryText(rule, categories)}`;
  });
}

/**
 * The Rules tab's filters. `rule`: a category, 'ask' for ask-each-time, or '' for all.
 * `subCategory`, with a category: a sub-category id, NO_SUB_CATEGORY, or '' for all of it.
 */
export interface RuleFilters {
  text: string;
  setBy: '' | 'ai' | 'user';
  rule: '' | 'ask' | Category;
  subCategory: string;
}

export const EMPTY_RULE_FILTERS: RuleFilters = { text: '', setBy: '', rule: '', subCategory: '' };

/**
 * Lines matching every filter. The text matches the name, its description or a memo
 * condition's text, case ignored; a category matches the rule or any memo condition.
 */
export function filterRuleLines(lines: readonly RuleLine[], filters: RuleFilters): RuleLine[] {
  const text = normalizeName(filters.text);
  const inCategory = (value: { category: Category; subCategory: string | null }) =>
    value.category === filters.rule && (filters.subCategory === '' || (value.subCategory ?? NO_SUB_CATEGORY) === filters.subCategory);
  return lines.filter(({ name, sample, entry }) => {
    const memoRules = entry?.memoRules ?? [];
    if (
      text &&
      !name.includes(text) &&
      !normalizeName(sample).includes(text) &&
      !memoRules.some((rule) => normalizeName(rule.contains).includes(text))
    ) {
      return false;
    }
    if (filters.setBy && (filters.setBy === 'user') !== Boolean(entry?.byUser)) {
      return false;
    }
    if (filters.rule === 'ask') {
      return entry !== undefined && isAskEachTime(entry);
    }
    if (!filters.rule) {
      return true;
    }
    return entry !== undefined && ((!isAskEachTime(entry) && inCategory(entry)) || memoRules.some(inCategory));
  });
}

/** A line's dropdown: remove from the map, ask each time, a category, or '' (not in the map, unchanged). */
export type RuleChoice = 'remove' | 'ask' | Category | '';

/** What the admin set on a line. */
export interface RuleDraft {
  choice: RuleChoice;
  /** Used with a category; empty for none. */
  subCategory: string;
  scope: RuleScope;
  overrideManual: boolean;
  /**
   * True once the admin picked "Apply to". A line opens on all history, but is sent only
   * when its rule changed or the admin picked Apply to: an unchanged line saved anyway
   * would mark the AI's entry as set by the admin.
   */
  scopeSet?: true;
  /** The name's memo conditions as edited (ADR-018); missing counts as none. */
  memoRules?: MemoRuleDraft[];
}

/**
 * One condition as edited: the text the memo contains, the amount range (as typed, read as
 * the Amount filter reads it; ADR-022), and the category it leads to.
 */
export interface MemoRuleDraft {
  contains: string;
  /** Missing or empty: open. */
  minAmount?: string;
  maxAmount?: string;
  /** '' until picked. */
  category: Category | '';
  /** Empty for none. */
  subCategory: string;
}

export const EMPTY_MEMO_RULE: MemoRuleDraft = { contains: '', category: '', subCategory: '' };

/** A line's draft before any change: the entry as it is; a change applies to all its history. */
export function initialDraft(entry: NameEntry | undefined): RuleDraft {
  const base = { scope: 'history' as const, overrideManual: false };
  if (!entry) {
    return { choice: '', subCategory: '', ...base };
  }
  const memoRules = (entry.memoRules ?? []).map((rule) => ({
    contains: rule.contains,
    ...(rule.minAmount !== undefined && { minAmount: String(rule.minAmount) }),
    ...(rule.maxAmount !== undefined && { maxAmount: String(rule.maxAmount) }),
    category: rule.category,
    subCategory: rule.subCategory ?? ''
  }));
  const memo = memoRules.length > 0 ? { memoRules } : {};
  return isAskEachTime(entry)
    ? { choice: 'ask', subCategory: '', ...base, ...memo }
    : { choice: entry.category, subCategory: entry.subCategory ?? '', ...base, ...memo };
}

/** A draft condition's parts: the tidied text and the parsed bounds (undefined when empty or not a number). */
function partsOf(rule: MemoRuleDraft) {
  return { contains: tidyMemoText(rule.contains), min: parseAmountBound(rule.minAmount ?? ''), max: parseAmountBound(rule.maxAmount ?? '') };
}

/** The conditions to send: the ones with text or an amount, and a category; open bounds left out. */
function memoRulesOf(draft: RuleDraft): MemoRule[] {
  return (draft.memoRules ?? []).flatMap((rule) => {
    const { contains, min, max } = partsOf(rule);
    if ((contains === '' && min === undefined && max === undefined) || rule.category === '') {
      return [];
    }
    return [
      {
        contains,
        ...(min !== undefined && { minAmount: min }),
        ...(max !== undefined && { maxAmount: max }),
        category: rule.category,
        subCategory: rule.subCategory.trim() || null
      }
    ];
  });
}

function changeOf(draft: RuleDraft): RuleChange | undefined {
  if (draft.choice === '') {
    return undefined;
  }
  if (draft.choice === 'remove') {
    return { remove: true };
  }
  const memoRules = memoRulesOf(draft);
  const memo = memoRules.length > 0 ? { memoRules } : {};
  if (draft.choice === 'ask') {
    return { askEachTime: true, ...memo };
  }
  return { category: draft.choice, subCategory: draft.subCategory.trim() || null, ...memo };
}

/** Whether the line's rule itself changed (the dropdown, the subcategory or the memo conditions). */
export function ruleChanged(line: RuleLine, draft: RuleDraft): boolean {
  const before = initialDraft(line.entry);
  const memoChanged = draft.choice !== 'remove' && JSON.stringify(memoRulesOf(draft)) !== JSON.stringify(memoRulesOf(before));
  return (
    draft.choice !== before.choice ||
    memoChanged ||
    (draft.choice !== 'remove' && draft.choice !== 'ask' && draft.subCategory.trim() !== before.subCategory.trim())
  );
}

/**
 * Why a line cannot be applied as it is, or undefined: a condition half filled in, an
 * amount that is not a number or a range that starts above its end, or conditions on a
 * name that has no rule of its own yet (it needs one for the other transactions).
 */
export function draftProblem(draft: RuleDraft): string | undefined {
  if (draft.choice === 'remove') {
    return undefined;
  }
  const rules = draft.memoRules ?? [];
  const typed = (value: string | undefined) => (value ?? '').trim() !== '';
  if (rules.some((rule) => (typed(rule.minAmount) && partsOf(rule).min === undefined) || (typed(rule.maxAmount) && partsOf(rule).max === undefined))) {
    return "A condition's amount must be a number.";
  }
  if (rules.some((rule) => {
    const { contains, min, max } = partsOf(rule);
    return (contains === '' && min === undefined && max === undefined) !== (rule.category === '');
  })) {
    return 'Each condition needs a category and memo text, an amount, or both.';
  }
  if (rules.some((rule) => {
    const { min, max } = partsOf(rule);
    return min !== undefined && max !== undefined && min > max;
  })) {
    return "A condition's amount range starts above its end.";
  }
  if (draft.choice === '' && memoRulesOf(draft).length > 0) {
    return 'Pick a rule for the name too: it applies when no condition matches.';
  }
  return undefined;
}

/** A line's draft after a change in the dialog; picking "Apply to" marks it as the admin's choice. */
export function updateDraft(draft: RuleDraft, change: Partial<RuleDraft>): RuleDraft {
  return change.scope !== undefined ? { ...draft, ...change, scopeSet: true } : { ...draft, ...change };
}

/** Whether Apply sends the line: its rule changed, or the admin applied it as it is to existing transactions. */
export function lineEdited(line: RuleLine, draft: RuleDraft): boolean {
  return ruleChanged(line, draft) || (draft.scopeSet === true && draft.scope !== 'future');
}

/**
 * The edits Apply sends: lines whose rule changed, and lines kept as they are whose Apply
 * to the admin picked (to bring existing transactions in line with the rule). A name not
 * in the map that stays so is no edit.
 */
export function editsFrom(lines: readonly RuleLine[], drafts: ReadonlyMap<string, RuleDraft>): RuleEdit[] {
  return lines.flatMap((line) => {
    const draft = drafts.get(line.name) ?? initialDraft(line.entry);
    const change = changeOf(draft);
    if (!change || !lineEdited(line, draft)) {
      return [];
    }
    return [{ name: line.name, change, scope: draft.scope, overrideManual: draft.overrideManual }];
  });
}

/** How many transactions Apply would write: the same rule as the function's. */
export function countWrites(all: readonly HomeTransaction[], edits: readonly RuleEdit[], selectedIds: ReadonlySet<string>): number {
  return planRuleWrites(all, edits, selectedIds).length;
}

/** The result line after "Edit rules". */
export function describeEditRules(result: { names: number; updated: number }): string {
  return `${plural(result.names, 'rule')} saved; ${plural(result.updated, 'transaction')} updated.`;
}
