// Pure rules for the transaction dialog: its starting values, what Save sends, and the
// result line. No Firebase or React imports; tested in Node.
import type { Category, Classification } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';

/** Where a transaction's category came from, as its badge says; undefined when it has none. */
export function sourceLabel(classification: Classification | undefined): 'Manual' | 'Rule' | 'AI' | undefined {
  if (!classification) {
    return undefined;
  }
  return classification.byUser ? 'Manual' : classification.byRule ? 'Rule' : 'AI';
}

/** Whether the bank's original amount is worth showing: another currency or another amount than charged. */
export function showsOriginal(tx: HomeTransaction): boolean {
  return tx.originalCurrency !== tx.chargedCurrency || Math.abs(tx.originalAmount) !== Math.abs(tx.chargedAmount);
}

/** The dialog's own fields: the note, and this transaction's category set by hand. */
export interface TransactionForm {
  note: string;
  /** '' while the transaction has none (not categorized, or needs a category). */
  category: Category | '';
  /** '' for none. */
  subCategory: string;
}

export function initialForm(tx: HomeTransaction): TransactionForm {
  return { note: tx.note ?? '', category: tx.classification?.category ?? '', subCategory: tx.classification?.subCategory ?? '' };
}

/** What Save writes besides the rule: only what changed. A category can be changed, not removed (Reset does that). */
export interface FormChanges {
  /** The new note; '' clears it. */
  note?: string;
  category?: { category: Category; subCategory: string | null };
}

export function formChanges(tx: HomeTransaction, form: TransactionForm): FormChanges {
  const before = initialForm(tx);
  const changes: FormChanges = {};
  if (form.note.trim() !== before.note.trim()) {
    changes.note = form.note;
  }
  if (form.category !== '' && (form.category !== before.category || form.subCategory !== before.subCategory)) {
    changes.category = { category: form.category, subCategory: form.subCategory || null };
  }
  return changes;
}

/** The parts Save wrote, for its result line, e.g. "rule (3 transactions)". */
export function describeSaved(parts: readonly string[]): string {
  return parts.length === 0 ? 'Nothing to save.' : `Saved: ${parts.join(', ')}.`;
}

/** The result line when one part failed after others were saved; the failure's own message follows it. */
export function describePartialSave(saved: readonly string[], failed: string, reason: string): string {
  return saved.length > 0 ? `Saved ${saved.join(', ')}, but saving the ${failed} failed: ${reason}` : `Saving the ${failed} failed: ${reason}`;
}
