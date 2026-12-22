// Contract of categorization (ADR-013), shared with the dashboard (dashboard/src imports
// it). Kept free of imports so either side can compile it. Functions cannot import the
// shared package, so CATEGORIES mirrors shared/src/categories.ts; a test there fails when
// the two drift apart.

/** Stable category ids stored in Firestore. Add new ones; renaming orphans stored data. */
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

/** Who decided: the model, or an admin (never overwritten by the model). */
export type CategorySource = 'ai' | 'admin';

/**
 * What a name means. An ask-each-time name (PayPal, Bit, a general store) cannot tell the
 * category by itself: each of its transactions is categorized by an admin.
 */
export type NameEntry =
  | { category: Category; subCategory: string | null; source: CategorySource }
  | { askEachTime: true; source: CategorySource };

/** `settings/merchant_categories`: normalized description → entry. One document (ADR-013). */
export interface NameMapDoc {
  names: Record<string, NameEntry>;
}

export const NAME_MAP_COLLECTION = 'settings';
export const NAME_MAP_DOC = 'merchant_categories';

/** A transaction's category, as the dashboard shows it. */
export interface Classification {
  /** Null: the name is set to ask each time and no admin has set this transaction yet. */
  category: Category | null;
  subCategory: string | null;
  source: CategorySource;
  /** True: follows the name's entry and changes with it. False: set on this transaction alone. */
  byName: boolean;
}

/** What turning "ask each time" on or off does to past transactions of the name (ADR-013). */
export type HistoryChoice = 'all' | 'fromNow';

export interface SetCategoryRequest {
  transactionId: string;
  category: Category;
}

export interface SetAskEachTimeRequest {
  transactionId: string;
  askEachTime: boolean;
  history: HistoryChoice;
}

export interface UpdateResponse {
  /** Transactions whose category changed. */
  updated: number;
}

/** Most transactions one categorizeSelected call takes (a whole history fits). */
export const MAX_SELECTED = 10_000;

/**
 * Selected transactions to categorize as if new: from the map as it is now (their
 * current category is replaced), unknown names through the classifier.
 */
export interface CategorizeSelectedRequest {
  transactionIds: string[];
}

export interface CategorizeResponse {
  /** The classifier used; null when every name was already in the map. */
  model: string | null;
  /** Transactions whose category changed (including to "needs category"). */
  categorized: number;
  /** Names the model answered, and how many of those it set to ask each time. */
  newNames: number;
  askEachTimeNames: number;
  /** Names the model failed on or skipped; their transactions wait for the next run. */
  failedNames: number;
}

export const CATEGORIZATION_FUNCTIONS = {
  setCategory: 'setCategory',
  setAskEachTime: 'setAskEachTime',
  categorizeSelected: 'categorizeSelected'
} as const;
