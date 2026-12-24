// Pure rules for "Edit rules" (ADR-015): an admin changes names' entries in the name map,
// and per name chooses which existing transactions follow. No Firebase imports; tested in
// rules.test.ts. The dashboard imports it too, to count what each choice touches.
import type { Category, Classification, MemoRule, NameEntry } from './api.js';
import { classificationFor, isByUser, normalizeName, same, type NameMap, type NamedTransaction } from './names.js';

/**
 * A name's new entry: removed (the AI is asked again), ask-each-time, or a category. The
 * last two carry the name's memo conditions (ADR-018), all of them: they replace the old.
 */
export type RuleChange =
  | { remove: true }
  | { askEachTime: true; memoRules?: MemoRule[] }
  | { category: Category; subCategory: string | null; memoRules?: MemoRule[] };

/** Which transactions of the name follow the change; the map changes in every case. */
export type RuleScope = 'future' | 'selected' | 'history';

export interface RuleEdit {
  /** The normalized name: the map key. */
  name: string;
  change: RuleChange;
  scope: RuleScope;
  /** Also change transactions of the name whose category was set manually. */
  overrideManual: boolean;
}

/** A transaction's new classification; null removes it (not categorized). */
export interface RuleWrite {
  id: string;
  classification: Classification | null;
}

/** The entry a change stores; undefined for a removed name. */
export function entryFor(change: RuleChange): NameEntry | undefined {
  if ('remove' in change) {
    return undefined;
  }
  // Firestore refuses undefined: an entry without conditions has no memoRules field.
  const memo = change.memoRules?.length ? { memoRules: change.memoRules } : {};
  return 'askEachTime' in change
    ? { askEachTime: true, byUser: true, ...memo }
    : { category: change.category, subCategory: change.subCategory, byUser: true, ...memo };
}

/** The map after the edits; every entry an edit writes is marked as set by an admin. */
export function applyRuleEdits(names: NameMap, edits: readonly RuleEdit[]): NameMap {
  const next = { ...names };
  for (const edit of edits) {
    const entry = entryFor(edit.change);
    if (entry) {
      next[edit.name] = entry;
    } else {
      delete next[edit.name];
    }
  }
  return next;
}

/**
 * The transactions each edit's scope reaches, with their new classification: none for
 * `future`; the selected ones of the name for `selected`; all of the name for `history`.
 * Rows set manually are left alone unless the edit overrides them. A removed name's rows
 * lose their classification, so the next scrape asks the AI again; rows already as the
 * change leaves them are not written.
 */
export function planRuleWrites(
  transactions: readonly NamedTransaction[],
  edits: readonly RuleEdit[],
  selectedIds: ReadonlySet<string>
): RuleWrite[] {
  const byName = new Map(edits.map((edit) => [edit.name, edit]));
  const writes: RuleWrite[] = [];
  for (const tx of transactions) {
    const edit = byName.get(normalizeName(tx.description));
    if (!edit || edit.scope === 'future' || (edit.scope === 'selected' && !selectedIds.has(tx.id))) {
      continue;
    }
    if (isByUser(tx) && !edit.overrideManual) {
      continue;
    }
    const entry = entryFor(edit.change);
    if (!entry) {
      if (tx.classification) {
        writes.push({ id: tx.id, classification: null });
      }
    } else {
      const classification = classificationFor(entry, tx.memo, tx.signedAmount);
      if (!same(tx.classification, classification)) {
        writes.push({ id: tx.id, classification });
      }
    }
  }
  return writes;
}
