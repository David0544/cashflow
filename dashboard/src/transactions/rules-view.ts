// Pure rules for the "Edit rules" dialog (ADR-015): the names the selected rows hold, each
// line's draft, and the edits Apply sends. No Firebase or React imports; tested in Node.
import type { Category, NameEntry } from '../../../functions/src/categorization/api.js';
import { isAskEachTime, isByUser, normalizeName, type NameMap } from '../../../functions/src/categorization/names.js';
import { planRuleWrites, type RuleChange, type RuleEdit, type RuleScope } from '../../../functions/src/categorization/rules.js';
import { plural } from '../format.js';
import type { CategoryDef } from '../../../functions/src/categorization/api.js';
import { categoryLabel, type HomeTransaction } from '../home/home-view.js';
import { NO_SUB_CATEGORY, subCategoryLabel } from './categories-view.js';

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
  const label = categoryLabel(entry.category, categories);
  return entry.subCategory ? `${label} · ${subCategoryLabel(categories, entry.category, entry.subCategory)}` : label;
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

/** Lines matching every filter; the text matches the name or its description, case ignored. */
export function filterRuleLines(lines: readonly RuleLine[], filters: RuleFilters): RuleLine[] {
  const text = normalizeName(filters.text);
  return lines.filter(({ name, sample, entry }) => {
    if (text && !name.includes(text) && !normalizeName(sample).includes(text)) {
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
    return (
      entry !== undefined &&
      !isAskEachTime(entry) &&
      entry.category === filters.rule &&
      (filters.subCategory === '' || (entry.subCategory ?? NO_SUB_CATEGORY) === filters.subCategory)
    );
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
}

/** A line's draft before any change: the entry as it is; a change applies to all its history. */
export function initialDraft(entry: NameEntry | undefined): RuleDraft {
  if (!entry) {
    return { choice: '', subCategory: '', scope: 'history', overrideManual: false };
  }
  return isAskEachTime(entry)
    ? { choice: 'ask', subCategory: '', scope: 'history', overrideManual: false }
    : { choice: entry.category, subCategory: entry.subCategory ?? '', scope: 'history', overrideManual: false };
}

function changeOf(draft: RuleDraft): RuleChange | undefined {
  if (draft.choice === '') {
    return undefined;
  }
  if (draft.choice === 'remove') {
    return { remove: true };
  }
  if (draft.choice === 'ask') {
    return { askEachTime: true };
  }
  return { category: draft.choice, subCategory: draft.subCategory.trim() || null };
}

/** Whether the line's rule itself changed (the dropdown or the subcategory). */
export function ruleChanged(line: RuleLine, draft: RuleDraft): boolean {
  const before = initialDraft(line.entry);
  return draft.choice !== before.choice || (draft.choice !== 'remove' && draft.choice !== 'ask' && draft.subCategory.trim() !== before.subCategory.trim());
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
