// Contract of categorization (ADR-013), shared with the dashboard (dashboard/src imports
// it). Kept free of imports so either side can compile it. Functions cannot import the
// shared package, so CATEGORIES mirrors shared/src/categories.ts; a test there fails when
// the two drift apart.

import type { RuleEdit } from './rules.js';

/**
 * The built-in category ids, the list's start (DEFAULT_CATEGORIES). Admins add and remove
 * categories in `settings/categories` (ADR-019), so a stored id is checked against that
 * list, not this one. Ids are stable: renaming one would orphan stored data.
 */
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

export type BuiltInCategory = (typeof CATEGORIES)[number];

/** A category id: a built-in one, or one an admin added (ADR-019). */
export type Category = string;

/** The AI's last resort (its prompt names it), so it can never be removed. */
export const FALLBACK_CATEGORY: BuiltInCategory = 'other';

/** Most categories the list holds; the AI reads them all on every run. */
export const MAX_CATEGORIES = 40;

/**
 * Each built-in category's display label and its description for the AI. Typed as a
 * Record so a category without them fails to compile. The categories document starts
 * from these (DEFAULT_CATEGORIES).
 */
export const CATEGORY_INFO: Record<BuiltInCategory, { label: string; description: string }> = {
  groceries: { label: 'Groceries', description: 'supermarkets, grocery and convenience stores, markets (e.g. Shufersal, Rami Levy, Victory, AM:PM)' },
  restaurants: { label: 'Restaurants', description: 'restaurants, cafes, bars, fast food, food delivery (e.g. Wolt, 10bis, Cibus)' },
  transport: { label: 'Transport', description: 'fuel, parking, tolls, public transport, taxis, car maintenance (e.g. Paz, Delek, Pango, Rav-Kav, Gett, Kvish 6)' },
  housing: { label: 'Housing', description: 'rent, mortgage, arnona, electricity, water, gas, home maintenance and furnishing' },
  health: { label: 'Health', description: 'pharmacies, doctors, dentists, health funds, medical tests (e.g. Super-Pharm, Maccabi, Clalit)' },
  shopping: { label: 'Shopping', description: 'clothing, electronics, general retail, online stores (e.g. AliExpress, Amazon, KSP, Zara)' },
  subscriptions: { label: 'Subscriptions', description: 'recurring digital services, streaming, phone and internet, gyms (e.g. Netflix, Spotify, Partner, Bezeq)' },
  travel: { label: 'Travel', description: 'flights, hotels, travel agencies, purchases abroad while travelling' },
  kids_education: { label: 'Kids & education', description: 'schools, kindergartens, courses, tuition, books, kids activities' },
  insurance_fees: { label: 'Insurance & fees', description: 'insurance premiums, bank and card fees, interest, government fees' },
  transfers_cash: { label: 'Transfers & cash', description: 'bank transfers, Bit or PayBox payments to people, ATM cash withdrawals' },
  income: { label: 'Income', description: 'salary, refunds of non-purchase origin, benefits, interest or dividends received' },
  other: { label: 'Other', description: 'anything that clearly fits none of the above' }
};

/**
 * A sub-category. Its id is what transactions and the name map store in `subCategory`;
 * sub-categories that existed before the list (ADR-016) keep their text as the id.
 */
export interface SubCategoryDef {
  id: string;
  label: string;
  /** The label in Hebrew; absent shows `label` there too. */
  labelHe?: string;
}

export interface CategoryDef {
  id: Category;
  label: string;
  /** The label in Hebrew; absent shows `label` there too. Never sent to the AI. */
  labelHe?: string;
  /** Sent to the AI to describe what belongs in the category. */
  description: string;
  /** Sorted by label. */
  subCategories: SubCategoryDef[];
  /**
   * True: money moved between the user's own pockets (ADR-020). Home's totals and spending
   * leave its transactions out, and the AI never picks it: only an admin sets it.
   */
  excludeFromTotals?: true;
}

/**
 * `settings/categories` (ADR-016): the categories in display order, each with its
 * sub-categories. Everyone with a role reads it; only functions write it.
 */
export interface CategoriesDoc {
  categories: CategoryDef[];
}

export const CATEGORIES_DOC = 'categories';

/** The list before anything is imported: the built-in categories, no sub-categories. */
export const DEFAULT_CATEGORIES: readonly CategoryDef[] = CATEGORIES.map((id) => ({ id, ...CATEGORY_INFO[id], subCategories: [] }));

/**
 * What the model, or an admin, said about a name. An ask-each-time name (PayPal, Bit, a
 * general store) cannot tell the category by itself: each of its transactions is set
 * manually. `byUser`: an admin set this entry in "Edit rules" (ADR-015); absent: the AI's.
 */
export type NameEntry = ({ category: Category; subCategory: string | null } | { askEachTime: true }) & {
  byUser?: true;
  /** Checked in order before the entry's own rule; absent when none (ADR-018). Only admins set them. */
  memoRules?: MemoRule[];
};

/**
 * "If the memo contains this text, the category is …" for one name (ADR-018). The text is
 * matched ignoring case and spacing; the first matching condition of a name wins.
 */
/**
 * One of a name's conditions (ADR-018, ADR-022): it matches a transaction when every part
 * it has matches, the memo text and the amount range. At least one part is set.
 */
export interface MemoRule {
  /** Comma-separated texts, any of which the memo contains; empty when only the amount counts. */
  contains: string;
  /**
   * The amount range, read as the Transactions tab's Amount filter reads it (amountInRange):
   * plain bounds compare the size, a negative one compares signed amounts. Absent: open.
   */
  minAmount?: number;
  maxAmount?: number;
  category: Category;
  subCategory: string | null;
}

/** Most memo conditions one name holds, and the longest text one matches. */
export const MAX_MEMO_RULES = 20;
export const MAX_MEMO_TEXT = 300;
/** The largest amount bound a condition takes, either sign. */
export const MAX_RULE_AMOUNT = 1_000_000_000;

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
  /** A listed sub-category of the category (ADR-016), or null for none. */
  subCategory: string | null;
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
  categorizeSelected: 'categorizeSelected',
  editCategories: 'editCategories'
} as const;

/**
 * A change to the categories list (ADR-016). Move: every rule and transaction of `from`
 * in the category goes to `to` (a listed sub-category, or null for none), so `from` can
 * then be removed. Remove: only a sub-category nothing uses. Add, rename and update change
 * the list only: ids never change, so no stored data does. `labelHe`: absent keeps the
 * current Hebrew label, empty removes it.
 */
export type EditCategoriesRequest =
  | { action: 'moveSubCategory'; category: Category; from: string; to: string | null }
  | { action: 'removeSubCategory'; category: Category; subCategory: string }
  | { action: 'addSubCategory'; category: Category; label: string; labelHe?: string }
  | { action: 'renameSubCategory'; category: Category; subCategory: string; label: string; labelHe?: string }
  /** `excludeFromTotals` (ADR-020): absent keeps the current value. */
  | { action: 'updateCategory'; category: Category; label: string; labelHe?: string; description: string; excludeFromTotals?: boolean }
  /** ADR-019: a new category at the end of the list; its id is made from the label. */
  | { action: 'addCategory'; label: string; labelHe?: string; description: string; excludeFromTotals?: boolean }
  /** ADR-019: only a category no rule or transaction uses, and never FALLBACK_CATEGORY. */
  | { action: 'removeCategory'; category: Category };

/** Longest category label, sub-category label and category description the list takes. */
export const MAX_CATEGORY_LABEL = 40;
export const MAX_SUB_CATEGORY_LABEL = 60;
export const MAX_CATEGORY_DESCRIPTION = 300;

export interface EditCategoriesResponse {
  /** Rules and transactions a move changed; zero for a remove. */
  rules: number;
  transactions: number;
}
