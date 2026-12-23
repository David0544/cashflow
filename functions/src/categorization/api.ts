// Contract of categorization (ADR-013), shared with the dashboard (dashboard/src imports
// it). Kept free of imports so either side can compile it. Functions cannot import the
// shared package, so CATEGORIES mirrors shared/src/categories.ts; a test there fails when
// the two drift apart.

/** Stable category ids stored in Firestore. Add new ones; renaming orphans stored data. */
import type { RuleEdit } from './rules.js';

export const CATEGORIES = [
  'groceries',
  'restaurants',
  'transport',
  'housing',
  'health',
  'shopping',
  'subscriptions',
  'travel',
  'kids_education',
  'insurance_fees',
  'transfers_cash',
  'income',
  'other'
] as const;

export type Category = (typeof CATEGORIES)[number];

/**
 * What the model, or an admin, said about a name. An ask-each-time name (PayPal, Bit, a
 * general store) cannot tell the category by itself: each of its transactions is set
 * manually. `byUser`: an admin set this entry in "Edit rules" (ADR-015); absent: the AI's.
 */
export type NameEntry = ({ category: Category; subCategory: string | null } | { askEachTime: true }) & { byUser?: true };

/**
 * `settings/merchant_categories`: normalized description → entry. One document, written by
 * the categorization job (new names) and by editRules (ADR-015); admins read it.
 */
export interface NameMapDoc {
  names: Record<string, NameEntry>;
}

export const NAME_MAP_COLLECTION = 'settings';
export const NAME_MAP_DOC = 'merchant_categories';

/** A transaction's category, as the dashboard shows it. */
export interface Classification {
  /** Null: an ask-each-time name, waiting for a category set manually. */
  category: Category | null;
  subCategory: string | null;
  /** True: set manually on this transaction; categorizing skips it unless asked to reset it. */
  byUser: boolean;
  /** True: from a map entry an admin set (shown as "Rule"); absent: from the AI's entry, or manual. */
  byRule?: true;
}

/** Selected transactions to set to one category manually (byUser). */
export interface SetCategoryRequest {
  transactionIds: string[];
  category: Category;
}

export interface SetCategoryResponse {
  /** Transactions written; ones deleted meanwhile (stale pending rows) are skipped. */
  updated: number;
}

/** "Edit rules" (ADR-015): changes to names' entries, each with the transactions that follow it. */
export interface EditRulesRequest {
  edits: RuleEdit[];
  /** The selected transactions: an edit with scope `selected` reaches only these. */
  transactionIds: string[];
}

export interface EditRulesResponse {
  /** Names changed in the map. */
  names: number;
  /** Transactions written; ones deleted meanwhile are skipped. */
  updated: number;
}

/** Most names one editRules call takes. */
export const MAX_RULE_EDITS = 1000;

/** Selected transactions to reset to not categorized: their classification is removed. */
export interface ResetCategoryRequest {
  transactionIds: string[];
}

/** Most transactions one setCategory or categorizeSelected call takes (a whole history fits). */
export const MAX_SELECTED = 10_000;

/**
 * Selected transactions to categorize as if new, from the name map (unknown names through
 * the classifier). Those set manually are skipped unless `resetManual`.
 */
export interface CategorizeSelectedRequest {
  transactionIds: string[];
  resetManual: boolean;
}

export interface CategorizeResponse {
  /** The classifier used; null when every name was already in the map. */
  model: string | null;
  /** Transactions whose category changed (including to "needs category"); the others already had it. */
  categorized: number;
  /** Transactions by where their category came from: the map as it was, or the classifier in this run. */
  fromMap: number;
  fromAi: number;
  /** Transactions whose name is ask-each-time: no category, shown as "Needs category". */
  needCategory: number;
  /** Names the model answered, and how many of those it set to ask each time. */
  newNames: number;
  askEachTimeNames: number;
  /** Names the model failed on or skipped; their transactions wait for the next run. */
  failedNames: number;
}

export const CATEGORIZATION_FUNCTIONS = {
  setCategory: 'setCategory',
  resetCategory: 'resetCategory',
  editRules: 'editRules',
  categorizeSelected: 'categorizeSelected'
} as const;
