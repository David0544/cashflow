// Pure planning for the name map (ADR-013): what categorizing changes in the map and in
// transactions. No Firebase imports; handlers.ts reads and writes, this decides. Tested
// in names.test.ts.
import type { Category, Classification, NameEntry } from './api.js';

/** The map key for a description: lowercase, trimmed, whitespace collapsed. */
export function normalizeName(description: string): string {
  return description.trim().toLowerCase().replace(/\s+/g, ' ');
}

export type NameMap = Record<string, NameEntry>;

/** A classifier's answer for one name, stored in the map as it is. */
export type NameAnswer = NameEntry;

export interface NamedTransaction {
  id: string;
  description: string;
  classification?: Classification;
}

export interface TransactionUpdate {
  id: string;
  classification: Classification;
}

export const isAskEachTime = (entry: NameEntry | undefined): entry is Extract<NameEntry, { askEachTime: true }> =>
  entry !== undefined && 'askEachTime' in entry;

/** True when the category was set manually on this transaction. */
export const isByUser = (tx: { classification?: Classification }): boolean => tx.classification?.byUser === true;

/**
 * A stored classification, or undefined for none or one from an earlier design (no
 * `byUser`), so those transactions are categorized again like new ones.
 */
export function currentClassification(value: unknown): Classification | undefined {
  return typeof (value as Partial<Classification> | null | undefined)?.byUser === 'boolean' ? (value as Classification) : undefined;
}

/** A transaction's classification from its name's entry. */
export function classificationFor(entry: NameEntry): Classification {
  return isAskEachTime(entry)
    ? { category: null, subCategory: null, byUser: false }
    : { category: entry.category, subCategory: entry.subCategory, byUser: false };
}

/** A category set manually on one transaction. The subcategory described the old category. */
export const manualClassification = (category: Category): Classification => ({ category, subCategory: null, byUser: true });

function same(a: Classification | undefined, b: Classification): boolean {
  return a?.category === b.category && a.subCategory === b.subCategory && a.byUser === b.byUser;
}

/**
 * Categorizes transactions as if new, whatever they have now: the ones whose name is in
 * the map get its classification (only when that changes something); the rest are
 * grouped by name (first transaction as the sample) for the classifier. The caller
 * decides whether ones set manually are included. An empty description has no name to
 * look up (and Firestore refuses an empty map key), so it stays unclassified.
 */
export function planAsNew<T extends NamedTransaction>(
  pending: readonly T[],
  names: NameMap
): { updates: TransactionUpdate[]; unknown: Map<string, T> } {
  const updates: TransactionUpdate[] = [];
  const unknown = new Map<string, T>();
  for (const tx of pending) {
    const key = normalizeName(tx.description);
    const entry = names[key];
    if (key === '') {
      continue;
    } else if (entry) {
      const classification = classificationFor(entry);
      if (!same(tx.classification, classification)) {
        updates.push({ id: tx.id, classification });
      }
    } else if (!unknown.has(key)) {
      unknown.set(key, tx);
    }
  }
  return { updates, unknown };
}

/**
 * Adds the classifier's answers for names still missing: an entry another run added
 * meanwhile stays, so a name's transactions never disagree between two runs.
 */
export function mergeAnswers(names: NameMap, answers: ReadonlyMap<string, NameAnswer>): { names: NameMap; added: string[] } {
  const merged = { ...names };
  const added: string[] = [];
  for (const [name, answer] of answers) {
    if (!(name in merged)) {
      merged[name] = answer;
      added.push(name);
    }
  }
  return { names: merged, added };
}
