// Pure rules for the Categories tab: filters, the AI column's dropdown, rule edits
// and what an Apply would change. No Firebase or React imports; tested in Node. Rule
// matching is the functions' own engine, so a preview here is exactly what Apply does.
import {
  CATEGORIES,
  type Category,
  type CategoryRule,
  type ClassificationSource
} from '../../../functions/src/categorization/api.js';
import { compileRules, deriveClassification, type CompiledRules } from '../../../functions/src/categorization/rules.js';
import { CATEGORY_LABELS, type HomeTransaction } from '../home/home-view.js';

export { CATEGORIES, CATEGORY_LABELS, compileRules };
export type { Category, CategoryRule, CompiledRules };

export type SourceFilter = ClassificationSource | 'none' | '';

export interface TransactionFilters {
  /** Case-insensitive part of the description or memo. */
  text: string;
  /** Account doc id; '' for all. */
  accountId: string;
  /** Shown category; 'none' for uncategorized; '' for all. */
  category: Category | 'none' | '';
  source: SourceFilter;
}

export const EMPTY_FILTERS: TransactionFilters = { text: '', accountId: '', category: '', source: '' };

export const SOURCE_LABELS: Record<ClassificationSource, string> = { manual: 'Manual', rule: 'Rule', ai: 'AI' };

export function filterTransactions(transactions: readonly HomeTransaction[], filters: TransactionFilters): HomeTransaction[] {
  const text = filters.text.trim().toLowerCase();
  return transactions.filter((tx) => {
    const shown = tx.classification;
    return (
      (text === '' || tx.description.toLowerCase().includes(text) || tx.memo.toLowerCase().includes(text)) &&
      (filters.accountId === '' || tx.accountId === filters.accountId) &&
      (filters.category === '' || (filters.category === 'none' ? !shown : shown?.category === filters.category)) &&
      (filters.source === '' || (filters.source === 'none' ? !shown : shown?.source === filters.source))
    );
  });
}

/** The AI column: the chosen value (manual, else the AI's), and whether it was changed by hand. */
export function aiCell(tx: HomeTransaction): { value: Category | ''; changed: boolean; aiCategory: Category | undefined } {
  const aiCategory = tx.ai?.category;
  return { value: tx.manual?.category ?? aiCategory ?? '', changed: tx.manual !== undefined, aiCategory };
}

/** A dropdown option's text; the AI's own answer is marked so it can be chosen back. */
export function optionLabel(category: Category, aiCategory: Category | undefined): string {
  return category === aiCategory ? `${CATEGORY_LABELS[category]} (AI)` : CATEGORY_LABELS[category];
}

/** A new rule's id: short, random, and unlike any in the set. */
export function newRuleId(existing: readonly CategoryRule[], random: () => string = () => crypto.randomUUID()): string {
  const taken = new Set(existing.map((rule) => rule.id));
  let id: string;
  do {
    id = `r-${random().replace(/-/g, '').slice(0, 8)}`;
  } while (taken.has(id));
  return id;
}

/** A contains rule for a transaction's description, in the category it shows (or other). */
export function ruleFromTransaction(tx: HomeTransaction, existing: readonly CategoryRule[]): CategoryRule {
  return {
    id: newRuleId(existing),
    pattern: tx.description,
    matchType: 'contains',
    category: tx.manual?.category ?? tx.classification?.category ?? tx.ai?.category ?? 'other',
    subCategory: null,
    enabled: true
  };
}

/** Rules added, removed and changed from one set to another, matched by id. */
export function diffRules(from: readonly CategoryRule[], to: readonly CategoryRule[]): { added: number; removed: number; changed: number } {
  const before = new Map(from.map((rule) => [rule.id, JSON.stringify(rule)]));
  const after = new Map(to.map((rule) => [rule.id, JSON.stringify(rule)]));
  return {
    added: [...after.keys()].filter((id) => !before.has(id)).length,
    removed: [...before.keys()].filter((id) => !after.has(id)).length,
    changed: [...after].filter(([id, json]) => before.has(id) && before.get(id) !== json).length
  };
}

/**
 * Transactions (of those given) whose shown category or its source would change if
 * these rules were applied. Rule and version changes alone do not count: the row looks
 * the same.
 */
export function wouldChange(transactions: readonly HomeTransaction[], rules: readonly CategoryRule[]): HomeTransaction[] {
  const compiled = compileRules(rules);
  return transactions.filter((tx) => {
    const next = deriveClassification(tx, compiled, 0);
    const now = tx.classification;
    return (next?.category ?? null) !== (now?.category ?? null) || (next?.source ?? null) !== (now?.source ?? null);
  });
}

/** Splits ids into parts of at most `size`, in order. */
export function chunk<T>(items: readonly T[], size: number): T[][] {
  const parts: T[][] = [];
  for (let start = 0; start < items.length; start += size) {
    parts.push(items.slice(start, start + size));
  }
  return parts;
}

/** One line on how an AI run went. */
export function describeAiRun(run: { model: string; categorized: number; missing: number; failed: number; notFound: number }): string {
  const problems = [
    run.missing > 0 && `${run.missing} got no answer`,
    run.failed > 0 && `${run.failed} failed (model call error; try again)`,
    run.notFound > 0 && `${run.notFound} no longer exist`
  ].filter(Boolean);
  return `${run.model} categorized ${run.categorized}${problems.length > 0 ? `; ${problems.join(', ')}` : ''}.`;
}
