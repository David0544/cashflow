// Pure rules for the Transactions tab (ADR-013): filters, each row's category state, and
// what the "Ask each time" checkbox asks. No Firebase or React imports; tested in Node.
import { CATEGORIES, type Category, type CategorySource, type NameEntry } from '../../../functions/src/categorization/api.js';
import { isAskEachTime, normalizeName, type NameMap } from '../../../functions/src/categorization/names.js';
import { CATEGORY_LABELS, type HomeTransaction } from '../home/home-view.js';

export { CATEGORIES, CATEGORY_LABELS };
export type { Category, NameMap };

const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

export const SOURCE_LABELS: Record<CategorySource, string> = { ai: 'AI', admin: 'Admin' };

/** Rows of an ask-each-time name still waiting for an admin's category. */
export const NEEDS_CATEGORY = 'needs';
/** Rows not categorized yet: not run yet, or the model failed on the name. */
export const NOT_CATEGORIZED = 'none';

export interface TransactionFilters {
  /** Case-insensitive part of the description or memo. */
  text: string;
  /** Account doc id; '' for all. */
  accountId: string;
  category: Category | typeof NEEDS_CATEGORY | typeof NOT_CATEGORIZED | '';
}

export const EMPTY_FILTERS: TransactionFilters = { text: '', accountId: '', category: '' };

export const needsCategory = (tx: HomeTransaction): boolean => tx.classification?.category === null;

export function filterTransactions(transactions: readonly HomeTransaction[], filters: TransactionFilters): HomeTransaction[] {
  const text = filters.text.trim().toLowerCase();
  return transactions.filter((tx) => {
    const category = tx.classification?.category;
    return (
      (text === '' || tx.description.toLowerCase().includes(text) || tx.memo.toLowerCase().includes(text)) &&
      (filters.accountId === '' || tx.accountId === filters.accountId) &&
      (filters.category === '' ||
        (filters.category === NEEDS_CATEGORY ? category === null : filters.category === NOT_CATEGORIZED ? !tx.classification : category === filters.category))
    );
  });
}

/** The row's name entry in the map; undefined when the name is not in it yet. */
export function entryOf(tx: HomeTransaction, names: NameMap): NameEntry | undefined {
  return names[normalizeName(tx.description)];
}

export const isAskEachTimeRow = (tx: HomeTransaction, names: NameMap): boolean => isAskEachTime(entryOf(tx, names));

/** A category an admin set on this transaction alone, which categorizing it as new replaces. */
const isHandSet = (tx: HomeTransaction): boolean => tx.classification?.byName === false && tx.classification.category !== null;

/** What "Categorize selected" confirms: how many rows, and how many hand-set categories it replaces. */
export function categorizeQuestion(selected: readonly HomeTransaction[]): string {
  const handSet = selected.filter(isHandSet).length;
  const replaced = handSet > 0 ? ` ${plural(handSet, 'category', 'categories')} you set by hand will be replaced.` : '';
  return `Categorize ${plural(selected.length, 'transaction')} as new, from the name map (new names go to the AI)?${replaced}`;
}

/** One way to answer the "Ask each time" question, as the dialog shows it. */
export interface HistoryOption {
  history: 'all' | 'fromNow';
  label: string;
  detail: string;
}

export interface AskEachTimeQuestion {
  title: string;
  options: [HistoryOption, HistoryOption];
}


/**
 * What the checkbox asks before changing a name (ADR-013), with the counts of past
 * transactions each choice touches. Turning "ask each time" off needs the row's own
 * category: it becomes the name's; null asks the admin to choose it first.
 */
export function askEachTimeQuestion(tx: HomeTransaction, all: readonly HomeTransaction[], askEachTime: boolean): AskEachTimeQuestion | { error: string } {
  const name = normalizeName(tx.description);
  const sameName = all.filter((candidate) => normalizeName(candidate.description) === name);
  if (askEachTime) {
    const categorized = sameName.filter((candidate) => candidate.classification?.category).length;
    return {
      title: `Ask for a category each time for "${tx.description}"? Each new transaction with this name will wait for your category.`,
      options: [
        { history: 'all', label: `Clear all ${plural(sameName.length, 'past transaction')}`, detail: `${plural(categorized, 'category', 'categories')} removed; set each one again.` },
        { history: 'fromNow', label: 'Only from now on', detail: 'Past transactions keep their category.' }
      ]
    };
  }
  const category = tx.classification?.category;
  if (!category) {
    return { error: "Choose this row's category first: it becomes the category of every transaction with this name." };
  }
  const handSet = sameName.filter((candidate) => candidate.classification?.category && candidate.classification.byName === false).length;
  const needing = sameName.filter((candidate) => !candidate.classification?.category).length;
  return {
    title: `Stop asking for "${tx.description}"? Its category becomes ${CATEGORY_LABELS[category]} for new transactions.`,
    options: [
      {
        history: 'all',
        label: `Apply to all ${plural(sameName.length, 'past transaction')}`,
        detail: handSet > 0 ? `Replaces ${plural(handSet, 'category', 'categories')} set by hand.` : 'None was set by hand.'
      },
      { history: 'fromNow', label: 'Only from now on', detail: `Categories set by hand stay; ${needing} still needing one get it.` }
    ]
  };
}

/** The result line after "Categorize selected". */
export function describeRun(result: { model: string | null; categorized: number; newNames: number; askEachTimeNames: number; failedNames: number }): string {
  const parts = [`${plural(result.categorized, 'transaction')} categorized`];
  if (result.model) {
    parts.push(`${plural(result.newNames, 'new name')} from ${result.model} (${result.askEachTimeNames} set to ask each time)`);
  }
  if (result.failedNames > 0) {
    parts.push(`${plural(result.failedNames, 'name')} failed; run again to retry`);
  }
  return `${parts.join('; ')}.`;
}
