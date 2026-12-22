// Pure rules for the Transactions tab (ADR-013): filters, each row's category state, and
// what the manual-only checkbox asks. No Firebase or React imports; tested in Node.
import { CATEGORIES, type Category, type CategorySource, type NameEntry } from '../../../functions/src/categorization/api.js';
import { isManualOnly, normalizeName, type NameMap } from '../../../functions/src/categorization/names.js';
import { CATEGORY_LABELS, type HomeTransaction } from '../home/home-view.js';

export { CATEGORIES, CATEGORY_LABELS };
export type { Category, NameMap };

export const SOURCE_LABELS: Record<CategorySource, string> = { ai: 'AI', admin: 'Admin' };

/** Rows a manual-only name still needs an admin's category for. */
export const NEEDS_CATEGORY = 'needs';
/** Rows not categorized yet: the job has not run, or the model failed on the name. */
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

export const isManualOnlyRow = (tx: HomeTransaction, names: NameMap): boolean => isManualOnly(entryOf(tx, names));

/** Transactions not yet categorized: what "Categorize new" would send. */
export const uncategorizedCount = (transactions: readonly HomeTransaction[]): number => transactions.filter((tx) => !tx.classification).length;

/** One way to answer the manual-only question, as the dialog shows it. */
export interface HistoryOption {
  history: 'all' | 'fromNow';
  label: string;
  detail: string;
}

export interface ManualOnlyQuestion {
  title: string;
  options: [HistoryOption, HistoryOption];
}

const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

/**
 * What the checkbox asks before changing a name (ADR-013), with the counts of past
 * transactions each choice touches. Turning manual-only off needs the row's own
 * category: it becomes the name's; null asks the admin to choose it first.
 */
export function manualOnlyQuestion(tx: HomeTransaction, all: readonly HomeTransaction[], manualOnly: boolean): ManualOnlyQuestion | { error: string } {
  const name = normalizeName(tx.description);
  const sameName = all.filter((candidate) => normalizeName(candidate.description) === name);
  if (manualOnly) {
    const categorized = sameName.filter((candidate) => candidate.classification?.category).length;
    return {
      title: `Make "${tx.description}" manual-only? Each new transaction with this name will need a category set by hand.`,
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
    title: `Turn off manual-only for "${tx.description}"? Its category becomes ${CATEGORY_LABELS[category]} for new transactions.`,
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

/** The result line after "Categorize new". */
export function describeRun(result: { model: string | null; categorized: number; newNames: number; manualOnlyNames: number; failedNames: number }): string {
  const parts = [`${plural(result.categorized, 'transaction')} categorized`];
  if (result.model) {
    parts.push(`${plural(result.newNames, 'new name')} from ${result.model} (${result.manualOnlyNames} manual-only)`);
  }
  if (result.failedNames > 0) {
    parts.push(`${plural(result.failedNames, 'name')} failed; run again to retry`);
  }
  return `${parts.join('; ')}.`;
}
