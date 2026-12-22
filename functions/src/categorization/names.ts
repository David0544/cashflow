// Pure planning for the name map (ADR-013): what the post-scrape job and the admin's
// dropdown and "Ask each time" checkbox change in the map and in transactions. No Firebase
// imports; handlers.ts reads and writes, this decides. Tested in names.test.ts.
import { RequestError } from '../admin-access.js';
import type { Category, Classification, HistoryChoice, NameEntry } from './api.js';

/** The map key for a description: lowercase, trimmed, whitespace collapsed. */
export function normalizeName(description: string): string {
  return description.trim().toLowerCase().replace(/\s+/g, ' ');
}

export type NameMap = Record<string, NameEntry>;

/** A classifier's answer for one name; `source` is added when it enters the map. */
export type NameAnswer = { category: Category; subCategory: string | null } | { askEachTime: true };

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

/**
 * A stored classification, or undefined for none or one left from the rules design
 * (ADR-012: no `byName`), so those transactions are categorized again like new ones.
 */
export function currentClassification(value: unknown): Classification | undefined {
  return typeof (value as Partial<Classification> | null | undefined)?.byName === 'boolean' ? (value as Classification) : undefined;
}

/** A transaction's classification when it follows its name's entry. */
export function classificationFor(entry: NameEntry): Classification {
  return isAskEachTime(entry)
    ? { category: null, subCategory: null, source: entry.source, byName: false }
    : { category: entry.category, subCategory: entry.subCategory, source: entry.source, byName: true };
}

function same(a: Classification | undefined, b: Classification): boolean {
  return a?.category === b.category && a.subCategory === b.subCategory && a.source === b.source && a.byName === b.byName;
}

/** The updates that actually change something. */
function changes(planned: readonly TransactionUpdate[], byId: ReadonlyMap<string, NamedTransaction>): TransactionUpdate[] {
  return planned.filter(({ id, classification }) => !same(byId.get(id)?.classification, classification));
}

/**
 * Categorizes transactions as if new, whatever they have now: the ones whose name is in
 * the map get its classification (only when that changes something); the rest are
 * grouped by name (first transaction as the sample) for the classifier. An empty description has no name to look up (and Firestore refuses an
 * empty map key), so it stays unclassified.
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
 * Adds the classifier's answers as `ai` entries, only for names still missing: an
 * admin's entry, even one written while the classifier ran, always stays.
 */
export function mergeAnswers(names: NameMap, answers: ReadonlyMap<string, NameAnswer>): { names: NameMap; added: string[] } {
  const merged = { ...names };
  const added: string[] = [];
  for (const [name, answer] of answers) {
    if (!(name in merged)) {
      merged[name] = { ...answer, source: 'ai' };
      added.push(name);
    }
  }
  return { names: merged, added };
}

export interface NamePlan {
  name: string;
  /** The name's new entry; undefined leaves the map as it is. */
  entry?: NameEntry;
  updates: TransactionUpdate[];
}

function target(transactions: readonly NamedTransaction[], id: string): { tx: NamedTransaction; name: string; sameName: NamedTransaction[] } {
  const tx = transactions.find((candidate) => candidate.id === id);
  if (!tx) {
    throw new RequestError('not-found', 'The transaction no longer exists.');
  }
  const name = normalizeName(tx.description);
  if (name === '') {
    throw new RequestError('failed-precondition', 'This transaction has no description to categorize by.');
  }
  return { tx, name, sameName: transactions.filter((candidate) => normalizeName(candidate.description) === name) };
}

/**
 * The dropdown. A normal name (or one not in the map yet) gets the category for every
 * transaction that follows it, past and future; an ask-each-time name's transaction gets it
 * alone. The subcategory is cleared: the old one described the old category.
 */
export function planSetCategory(names: NameMap, transactions: readonly NamedTransaction[], transactionId: string, category: Category): NamePlan {
  const { tx, name, sameName } = target(transactions, transactionId);
  const byId = new Map(transactions.map((candidate) => [candidate.id, candidate]));
  if (isAskEachTime(names[name])) {
    const own: Classification = { category, subCategory: null, source: 'admin', byName: false };
    return { name, updates: changes([{ id: tx.id, classification: own }], byId) };
  }
  const entry: NameEntry = { category, subCategory: null, source: 'admin' };
  const follows = sameName.filter((candidate) => candidate.id === tx.id || candidate.classification?.byName !== false);
  return { name, entry, updates: changes(follows.map(({ id }) => ({ id, classification: classificationFor(entry) })), byId) };
}

/**
 * The "Ask each time" checkbox (ADR-013).
 * On: `all` clears every transaction of the name to "needs category"; `fromNow` keeps
 * their categories as their own, and only those without one need a category.
 * Off: the row's category becomes the name's; `all` gives it to every transaction of the
 * name, `fromNow` only to those still needing one (hand-set ones stay).
 */
export function planSetAskEachTime(
  names: NameMap,
  transactions: readonly NamedTransaction[],
  transactionId: string,
  askEachTime: boolean,
  history: HistoryChoice
): NamePlan {
  const { tx, name, sameName } = target(transactions, transactionId);
  const byId = new Map(transactions.map((candidate) => [candidate.id, candidate]));
  if (isAskEachTime(names[name]) === askEachTime) {
    return { name, updates: [] };
  }
  if (askEachTime) {
    const entry: NameEntry = { askEachTime: true, source: 'admin' };
    const needs = classificationFor(entry);
    const planned = sameName.flatMap(({ id, classification }): TransactionUpdate[] => {
      if (history === 'all' || !classification) {
        return [{ id, classification: needs }];
      }
      return classification.byName ? [{ id, classification: { ...classification, byName: false } }] : [];
    });
    return { name, entry, updates: changes(planned, byId) };
  }
  const own = tx.classification;
  if (!own?.category) {
    throw new RequestError('failed-precondition', "Choose this row's category first: it becomes the name's category.");
  }
  const entry: NameEntry = { category: own.category, subCategory: own.subCategory, source: 'admin' };
  const planned = sameName
    .filter(({ classification }) => history === 'all' || !classification?.category)
    .map(({ id }) => ({ id, classification: classificationFor(entry) }));
  return { name, entry, updates: changes(planned, byId) };
}
