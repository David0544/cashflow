// Pure planning for the name map (ADR-013): what categorizing changes in the map and in
// transactions. No Firebase imports; handlers.ts reads and writes, this decides. Tested
// in names.test.ts.
import type { Category, Classification, MemoRule, NameEntry } from './api.js';

/** The map key for a description: lowercase, trimmed, whitespace collapsed. */
export function normalizeName(description: string): string {
  return description.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * A memo condition's text as stored (ADR-018): comma-separated texts, each trimmed with
 * spacing collapsed, joined by ", "; empty parts dropped (" a ,, b " → "a, b").
 */
export function tidyMemoText(contains: string): string {
  return contains
    .split(',')
    .map((part) => part.trim().replace(/\s+/g, ' '))
    .filter((part) => part !== '')
    .join(', ');
}

/** The texts a memo condition matches, any one of them, normalized like names. */
export function memoTerms(contains: string): string[] {
  return contains
    .split(',')
    .map(normalizeName)
    .filter((term) => term !== '');
}

export type NameMap = Record<string, NameEntry>;

/** A classifier's answer for one name, stored in the map as it is. */
export type NameAnswer = NameEntry;

export interface NamedTransaction {
  id: string;
  description: string;
  /** Matched by the name's memo conditions (ADR-018); missing counts as empty. */
  memo?: string;
  /** Matched by a condition's amount range (ADR-022); missing never matches one. */
  signedAmount?: number;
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

/**
 * Whether an amount is within the bounds, as the Transactions tab's Amount filter reads
 * them: plain bounds compare the size (200 matches +200 and -200); a negative bound
 * compares signed amounts (-200 to -100: money out only). An absent bound is open.
 */
export function amountInRange(signedAmount: number, min: number | undefined, max: number | undefined): boolean {
  const signed = (min ?? 0) < 0 || (max ?? 0) < 0;
  const amount = signed ? signedAmount : Math.abs(signedAmount);
  return (min === undefined || amount >= min) && (max === undefined || amount <= max);
}

/**
 * The first of the entry's conditions the transaction matches (ADR-018, ADR-022): every
 * part the condition has holds. The memo part: the memo contains any of its
 * comma-separated texts, ignoring case and spacing. The amount part: amountInRange.
 */
export function memoRuleFor(entry: NameEntry, memo: string | undefined, signedAmount?: number): MemoRule | undefined {
  const text = normalizeName(memo ?? '');
  return entry.memoRules?.find((rule) => {
    const terms = memoTerms(rule.contains);
    const hasAmount = rule.minAmount !== undefined || rule.maxAmount !== undefined;
    // A condition with neither part would match everything; editRules refuses it.
    if (terms.length === 0 && !hasAmount) {
      return false;
    }
    const memoMatches = terms.length === 0 || (text !== '' && terms.some((term) => text.includes(term)));
    const amountMatches = !hasAmount || (signedAmount !== undefined && amountInRange(signedAmount, rule.minAmount, rule.maxAmount));
    return memoMatches && amountMatches;
  });
}

/**
 * A transaction's classification from its name's entry, memo and amount: a matching
 * condition first, else the entry's own rule. `byRule` marks a rule an admin set;
 * conditions are only ever an admin's.
 */
export function classificationFor(entry: NameEntry, memo?: string, signedAmount?: number): Classification {
  const memoRule = memoRuleFor(entry, memo, signedAmount);
  if (memoRule) {
    return { category: memoRule.category, subCategory: memoRule.subCategory, byUser: false, byRule: true };
  }
  // Firestore refuses undefined, so byRule is left out rather than false.
  const rule = entry.byUser ? { byRule: true as const } : {};
  return isAskEachTime(entry)
    ? { category: null, subCategory: null, byUser: false, ...rule }
    : { category: entry.category, subCategory: entry.subCategory, byUser: false, ...rule };
}

/** A category set manually on one transaction. The subcategory described the old category. */
export const manualClassification = (category: Category, subCategory: string | null = null): Classification => ({ category, subCategory, byUser: true });

export function same(a: Classification | undefined, b: Classification): boolean {
  return a?.category === b.category && a.subCategory === b.subCategory && a.byUser === b.byUser && !!a.byRule === !!b.byRule;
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
      const classification = classificationFor(entry, tx.memo, tx.signedAmount);
      if (!same(tx.classification, classification)) {
        updates.push({ id: tx.id, classification });
      }
    } else if (!unknown.has(key)) {
      unknown.set(key, tx);
    }
  }
  return { updates, unknown };
}

/** Where a run's transactions got their category: counted per transaction, not per name. */
export interface SourceCounts {
  /** Names the map already had before the run. */
  fromMap: number;
  /** Names the classifier answered in this run. */
  fromAi: number;
  /** Of both, names marked ask-each-time: no category, shown as "Needs category". */
  needCategory: number;
}

/**
 * Counts the transactions a run categorized by where their name's entry came from: the
 * map as it was before the run, or the classifier's answers added during it. Names still
 * missing afterwards (the classifier failed on them) and empty descriptions count nowhere.
 */
export function countSources(pending: readonly NamedTransaction[], before: NameMap, after: NameMap): SourceCounts {
  const counts: SourceCounts = { fromMap: 0, fromAi: 0, needCategory: 0 };
  for (const tx of pending) {
    const key = normalizeName(tx.description);
    const entry = key === '' ? undefined : (before[key] ?? after[key]);
    if (!entry) {
      continue;
    }
    if (before[key]) {
      counts.fromMap += 1;
    } else {
      counts.fromAi += 1;
    }
    if (isAskEachTime(entry) && !memoRuleFor(entry, tx.memo, tx.signedAmount)) {
      counts.needCategory += 1;
    }
  }
  return counts;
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
