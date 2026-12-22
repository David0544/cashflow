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
 * What a name means. A manual-only name (PayPal, Bit, a general store) cannot tell the
 * category by itself: each of its transactions is categorized by an admin.
 */
export type NameEntry =
  | { category: Category; subCategory: string | null; source: CategorySource }
  | { manualOnly: true; source: CategorySource };

/** `settings/merchant_categories`: normalized description → entry. One document (ADR-013). */
export interface NameMapDoc {
  names: Record<string, NameEntry>;
}

export const NAME_MAP_COLLECTION = 'settings';
export const NAME_MAP_DOC = 'merchant_categories';

/** A transaction's category, as the dashboard shows it. */
export interface Classification {
  /** Null: the name is manual-only and no admin has set this transaction yet. */
  category: Category | null;
  subCategory: string | null;
  source: CategorySource;
  /** True: follows the name's entry and changes with it. False: set on this transaction alone. */
  byName: boolean;
}

/** What turning manual-only on or off does to past transactions of the name (ADR-013). */
export type HistoryChoice = 'all' | 'fromNow';

export interface SetCategoryRequest {
  transactionId: string;
  category: Category;
}

export interface SetManualOnlyRequest {
  transactionId: string;
  manualOnly: boolean;
  history: HistoryChoice;
}

export interface UpdateResponse {
  /** Transactions whose category changed. */
  updated: number;
}

export interface CategorizePendingResponse {
  /** The classifier used; null when every name was already in the map. */
  model: string | null;
  /** Transactions that got a category (or "needs category") in this run. */
  categorized: number;
  /** Names the model answered, and how many of those it marked manual-only. */
  newNames: number;
  manualOnlyNames: number;
  /** Names the model failed on or skipped; their transactions wait for the next run. */
  failedNames: number;
}

export const CATEGORIZATION_FUNCTIONS = {
  setCategory: 'setCategory',
  setManualOnly: 'setManualOnly',
  categorizePending: 'categorizePending'
} as const;
