// Pure rules for the Transactions tab (ADR-013): filters, each row's category state, and
// what "Categorize selected" asks. No Firebase or React imports; tested in Node.
import { CATEGORIES, type Category } from '../../../functions/src/categorization/api.js';
import { isByUser } from '../../../functions/src/categorization/names.js';
import { CATEGORY_LABELS, type HomeTransaction } from '../home/home-view.js';

export { CATEGORIES, CATEGORY_LABELS, isByUser };
export type { Category };

const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

/** Rows of an ask-each-time name still waiting for a category set manually. */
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

/**
 * What "Categorize selected" asks before running: nothing when no selected row was set
 * manually; otherwise whether to reset those too.
 */
export function resetManualQuestion(selected: readonly HomeTransaction[]): string | undefined {
  const manual = selected.filter(isByUser).length;
  if (manual === 0) {
    return undefined;
  }
  const which =
    manual < selected.length ? `${manual} of the ${plural(selected.length, 'selected transaction')}` : manual === 1 ? 'The selected transaction' : `All ${manual} selected transactions`;
  const [have, them] = manual === 1 ? ['has', 'it'] : ['have', 'them'];
  return `${which} ${have} a category set manually. Reset ${them} too?`;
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
