// Pure rules for the Transactions tab (ADR-013): filters, each row's category state, and
// what "Categorize selected" asks. No Firebase or React imports; tested in Node.
import { type Category } from '../../../functions/src/categorization/api.js';
import { amountInRange, isByUser } from '../../../functions/src/categorization/names.js';
import type { Language } from '../../../functions/src/preferences/api.js';
import { toDayString, type HomeTransaction } from '../home/home-view.js';
import { en, type Messages } from '../i18n/en.js';
import { NO_SUB_CATEGORY } from './categories-view.js';

export { isByUser, NO_SUB_CATEGORY };
export type { Category };

/** The sentences these rules build, in the screen's language (English by default). */
type TransactionMessages = Messages['transactions'];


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
  return transactions.filter((tx) => {
    const category = tx.classification?.category;
    return (
      (filters.direction === '' || tx.direction === filters.direction) &&
      amountInRange(tx.signedAmount, min, max) &&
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

/** The keys of a pressed key that select-all looks at. */
export interface KeyPress {
  code: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
}

/**
 * Whether a click on a row selects: always with a mouse or pen, but a finger's tap only in
 * selection mode, which a long press starts; a tap while scrolling a list must not select.
 */
export function clickSelects(pointerType: string, selecting: boolean): boolean {
  return pointerType !== 'touch' || selecting;
}

/**
 * Whether a key press is Ctrl+A (⌘A on a Mac). Goes by the physical key, so it also works
 * with a Hebrew layout, where that key types ש.
 */
export function isSelectAllKey(press: KeyPress): boolean {
  return press.code === 'KeyA' && (press.ctrlKey || press.metaKey) && !press.altKey && !press.shiftKey;
}

/**
 * The selection without rows that are not shown, so actions never reach rows hidden by a
 * filter or the date range; the same set when nothing is hidden.
 */
export function shownSelection(selected: ReadonlySet<string>, rowIds: readonly string[]): ReadonlySet<string> {
  const shown = new Set(rowIds);
  return [...selected].every((id) => shown.has(id)) ? selected : new Set([...selected].filter((id) => shown.has(id)));
}

/** The selected rows among `all`, in its order. */
export function selectedRows(all: readonly HomeTransaction[], selected: ReadonlySet<string>): HomeTransaction[] {
  return all.filter((tx) => selected.has(tx.id));
}

/** The actions running, on the selected rows or the open transaction; more can be added here. */
export type SelectionAction = 'apply' | 'reset' | 'categorize' | 'saveTransaction';

/** The selection bar's Edit button: what is running, or Edit when nothing on the selection is. */
export function selectionEditLabel(busy: SelectionAction | undefined, m: TransactionMessages = en.transactions): string {
  switch (busy) {
    case 'apply':
      return m.applying;
    case 'categorize':
      return m.categorizing;
    case 'reset':
      return m.resetting;
    default:
      return m.edit;
  }
}

/**
 * What "Categorize selected" asks before running: nothing when no selected row was set
 * manually; otherwise whether to reset those too.
 */
export function resetManualQuestion(selected: readonly HomeTransaction[], m: TransactionMessages = en.transactions): string | undefined {
  const manual = selected.filter(isByUser).length;
  return manual === 0 ? undefined : m.resetManualQuestion(manual, selected.length);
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
export function runParts(run: RunCounts, m: TransactionMessages = en.transactions): string[] {
  if (run.fromMap === undefined) {
    return [m.runCategorized(run.categorized), ...(run.model ? [m.runNewNamesFrom(run.newNames, run.model)] : [])];
  }
  const ai = run.model ? m.runByModel(run.fromAi ?? 0, run.model, run.newNames) : '';
  const parts = [`${m.runFromMap(run.fromMap)}${ai}`];
  if (run.needCategory) {
    parts.push(m.runNeedCategory(run.needCategory));
  }
  parts.push(m.runChanged(run.categorized));
  return parts;
}

/**
 * What "Reset" asks before removing the selected rows' categories: how many, how many of
 * those were set manually (lost too), and that the next scrape categorizes them again.
 */
export function resetQuestion(selected: readonly HomeTransaction[], m: TransactionMessages = en.transactions): string {
  return m.resetQuestion(selected.length, selected.filter(isByUser).length);
}

/** The result line after "Reset". */
export function describeReset(updated: number, m: TransactionMessages = en.transactions): string {
  return m.resetDone(updated);
}

/** What Apply sets on every selected row: a category set by hand, and a new note or none. */
export interface SelectionEdit {
  category?: { category: Category; subCategory: string | null };
  /** The new note; '' removes the notes of the rows that have one. */
  note?: string;
}

/**
 * The edit of the selection window's fields; undefined while there is nothing to apply. A blank
 * note changes no note, unless the notes are to be removed.
 */
export function selectionEdit(category: Category | undefined, subCategory: string, note: string, removeNotes = false): SelectionEdit | undefined {
  const edit: SelectionEdit = {};
  if (category) {
    edit.category = { category, subCategory: subCategory || null };
  }
  if (removeNotes) {
    edit.note = '';
  } else if (note.trim() !== '') {
    edit.note = note.trim();
  }
  return edit.category || edit.note !== undefined ? edit : undefined;
}

/** The rows that have a note. */
export function withNotes(rows: readonly HomeTransaction[]): HomeTransaction[] {
  return rows.filter((tx) => (tx.note ?? '').trim() !== '');
}

/** How many of the rows have another note, which setting `note` on them replaces. */
export function notesToReplace(rows: readonly HomeTransaction[], note: string): number {
  return rows.filter((tx) => (tx.note ?? '').trim() !== '' && (tx.note ?? '').trim() !== note.trim()).length;
}

/** The result line after "Set category". */
export function describeSetCategory(updated: number, label: string, m: TransactionMessages = en.transactions): string {
  return m.setDone(updated, label);
}

/** The result line after "Categorize selected". */
export function describeRun(
  result: RunCounts & { fromMap: number; fromAi: number; failedNames: number },
  m: TransactionMessages = en.transactions
): string {
  const [sources, ...rest] = runParts(result, m);
  const parts = [m.runSummary(result.fromMap + result.fromAi, sources!), ...rest];
  if (result.failedNames > 0) {
    parts.push(m.runFailed(result.failedNames));
  }
  return `${parts.join('; ')}.`;
}

/**
 * The rows in groups of one day each (the local day of `date`), in the order of each
 * day's first row; a day's rows keep their order. The Transactions tab shows a heading per day.
 */
export function groupByDay<T extends { date: string }>(rows: readonly T[]): { day: string; rows: T[] }[] {
  const days = new Map<string, T[]>();
  for (const row of rows) {
    const day = toDayString(new Date(row.date));
    days.set(day, [...(days.get(day) ?? []), row]);
  }
  return [...days].map(([day, dayRows]) => ({ day, rows: dayRows }));
}

/**
 * A day's heading (YYYY-MM-DD), e.g. "Thursday 24 December" or "יום חמישי, 24 בדצמבר", with
 * the year only when it is not the current one.
 */
export function dayHeading(day: string, language: Language, now = new Date()): string {
  const date = new Date(`${day}T00:00:00`);
  return date.toLocaleDateString(language === 'he' ? 'he-IL' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' })
  });
}
