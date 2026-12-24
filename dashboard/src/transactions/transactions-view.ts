// Pure rules for the Transactions tab (ADR-013): filters, each row's category state, and
// what "Categorize selected" asks. No Firebase or React imports; tested in Node.
import { type Category } from '../../../functions/src/categorization/api.js';
import { isByUser } from '../../../functions/src/categorization/names.js';
import { plural } from '../format.js';
import type { HomeTransaction } from '../home/home-view.js';
import { NO_SUB_CATEGORY } from './categories-view.js';

export { isByUser, NO_SUB_CATEGORY };
export type { Category };


/** Rows of an ask-each-time name still waiting for a category set manually. */
export const NEEDS_CATEGORY = 'needs';
/** Rows not categorized yet: not run yet, or the model failed on the name. */
export const NOT_CATEGORIZED = 'none';

export interface TransactionFilters {
  /** Case-insensitive part of the description, memo or note. */
  text: string;
  /** Account doc id; '' for all. */
  accountId: string;
  category: Category | typeof NEEDS_CATEGORY | typeof NOT_CATEGORIZED | '';
  /** With a category: a sub-category id, NO_SUB_CATEGORY, or '' for all of the category. */
  subCategory: string;
  /**
   * Inclusive bounds on the amount, as typed; '' or anything not a number means no bound.
   * With no negative bound they apply to the amount without its sign (a charge and a refund
   * of 200 both match 200); a negative bound compares signed amounts, as the table shows
   * them (-500 to -100: charges of 100 to 500). Currencies are not converted.
   */
  minAmount: string;
  maxAmount: string;
  /** Money in (credit), money out (debit), or '' for both; neutral (zero) rows show only under both. */
  direction: 'credit' | 'debit' | '';
}


export const EMPTY_FILTERS: TransactionFilters = { text: '', accountId: '', category: '', subCategory: '', minAmount: '', maxAmount: '', direction: '' };

/** A typed bound as a number; undefined for none. Accepts "1,200", spaces and a Unicode minus. */
export function parseAmountBound(value: string): number | undefined {
  const cleaned = value.replace(/[,\s]/g, '').replace(/\u2212/g, '-');
  if (cleaned === '' || cleaned === '-') {
    return undefined;
  }
  const amount = Number(cleaned);
  return Number.isFinite(amount) ? amount : undefined;
}

export const needsCategory = (tx: HomeTransaction): boolean => tx.classification?.category === null;

export function filterTransactions(transactions: readonly HomeTransaction[], filters: TransactionFilters): HomeTransaction[] {
  const text = filters.text.trim().toLowerCase();
  const min = parseAmountBound(filters.minAmount);
  const max = parseAmountBound(filters.maxAmount);
  const signed = (min ?? 0) < 0 || (max ?? 0) < 0;
  return transactions.filter((tx) => {
    const category = tx.classification?.category;
    const amount = signed ? tx.signedAmount : Math.abs(tx.signedAmount);
    return (
      (filters.direction === '' || tx.direction === filters.direction) &&
      (min === undefined || amount >= min) &&
      (max === undefined || amount <= max) &&
      (text === '' || [tx.description, tx.memo, tx.note ?? ''].some((field) => field.toLowerCase().includes(text))) &&
      (filters.accountId === '' || tx.accountId === filters.accountId) &&
      (filters.category === '' ||
        (filters.category === NEEDS_CATEGORY ? category === null : filters.category === NOT_CATEGORIZED ? !tx.classification : category === filters.category)) &&
      (filters.subCategory === '' || (tx.classification?.subCategory ?? NO_SUB_CATEGORY) === filters.subCategory)
    );
  });
}

/** How a row was clicked: `add` for Ctrl/⌘ or a tap in touch selection mode, `range` for Shift. */
export interface RowClick {
  id: string;
  /** The row last clicked, where a range starts. */
  anchor: string | undefined;
  add: boolean;
  range: boolean;
}

/**
 * The selection after a click on a row, as in a file manager. A plain click selects only
 * that row (or clears it when it was the only one selected). Adding toggles the row and
 * keeps the rest. A range selects every shown row from the anchor through this one, in
 * either direction, replacing the selection, or added to it with `add` too; with no anchor
 * among the shown rows it acts as a click without range.
 */
export function nextSelection(rowIds: readonly string[], selected: ReadonlySet<string>, click: RowClick): Set<string> {
  const from = click.anchor === undefined ? -1 : rowIds.indexOf(click.anchor);
  const to = rowIds.indexOf(click.id);
  if (click.range && from >= 0 && to >= 0) {
    const block = rowIds.slice(Math.min(from, to), Math.max(from, to) + 1);
    return new Set(click.add ? [...selected, ...block] : block);
  }
  if (click.add) {
    const next = new Set(selected);
    if (next.has(click.id)) {
      next.delete(click.id);
    } else {
      next.add(click.id);
    }
    return next;
  }
  return selected.size === 1 && selected.has(click.id) ? new Set() : new Set([click.id]);
}

/**
 * The selection without rows that are not shown, so actions never reach rows hidden by a
 * filter or the date range; the same set when nothing is hidden.
 */
export function shownSelection(selected: ReadonlySet<string>, rowIds: readonly string[]): ReadonlySet<string> {
  const shown = new Set(rowIds);
  return [...selected].every((id) => shown.has(id)) ? selected : new Set([...selected].filter((id) => shown.has(id)));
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

/** What a categorization run reports; the counts are absent on runs recorded before they were kept. */
export interface RunCounts {
  model: string | null;
  categorized: number;
  fromMap?: number;
  fromAi?: number;
  needCategory?: number;
  newNames: number;
}

/**
 * Where a run's categories came from, how many need one, and how many changed, e.g.
 * ["15 from the name map, 3 by gemini (2 new names)", "2 need a category", "11 changed"].
 * Shared by the result line and the System tab.
 */
export function runParts(run: RunCounts): string[] {
  if (run.fromMap === undefined) {
    return [`${run.categorized} categorized`, ...(run.model ? [`${plural(run.newNames, 'new name')} from ${run.model}`] : [])];
  }
  const ai = run.model ? `, ${run.fromAi ?? 0} by ${run.model} (${plural(run.newNames, 'new name')})` : '';
  const parts = [`${run.fromMap} from the name map${ai}`];
  if (run.needCategory) {
    parts.push(`${run.needCategory} ${run.needCategory === 1 ? 'needs' : 'need'} a category`);
  }
  parts.push(`${run.categorized} changed`);
  return parts;
}

/**
 * What "Reset" asks before removing the selected rows' categories: how many, how many of
 * those were set manually (lost too), and that the next scrape categorizes them again.
 */
export function resetQuestion(selected: readonly HomeTransaction[]): string {
  const manual = selected.filter(isByUser).length;
  const who = manual === selected.length && manual > 1 ? 'All of them' : String(manual);
  const lost = manual === 0 ? '' : ` ${who} ${manual === 1 ? 'has' : 'have'} a category set manually.`;
  return `Reset ${plural(selected.length, 'transaction')} to not categorized?${lost} The next scrape categorizes them again from the name map.`;
}

/** The result line after "Reset". */
export function describeReset(updated: number): string {
  return `${plural(updated, 'transaction')} reset to not categorized.`;
}

/** The note the selected rows share, to start the note dialog from; '' when they differ or have none. */
export function sharedNote(selected: readonly HomeTransaction[]): string {
  const notes = new Set(selected.map((tx) => tx.note ?? ''));
  return notes.size === 1 ? [...notes][0]! : '';
}

/** The result line after saving a note; `note` null: it was cleared. */
export function describeSetNote(updated: number, note: string | null): string {
  return note === null ? `Note cleared on ${plural(updated, 'transaction')}.` : `Note saved on ${plural(updated, 'transaction')}.`;
}

/** The result line after "Set category". */
export function describeSetCategory(updated: number, label: string): string {
  return `${plural(updated, 'transaction')} set to ${label}.`;
}

/** The result line after "Categorize selected". */
export function describeRun(result: RunCounts & { fromMap: number; fromAi: number; failedNames: number }): string {
  const [sources, ...rest] = runParts(result);
  const parts = [`${plural(result.fromMap + result.fromAi, 'transaction')} categorized: ${sources}`, ...rest];
  if (result.failedNames > 0) {
    parts.push(`${plural(result.failedNames, 'name')} failed; run again to retry`);
  }
  return `${parts.join('; ')}.`;
}
