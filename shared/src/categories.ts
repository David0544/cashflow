// The built-in category ids, stable in Firestore: renaming one orphans every transaction
// already stored with it. Admins add more to the list in settings/categories (ADR-019),
// so a stored category is any id, not only these.
export const TRANSACTION_CATEGORIES = [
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

export type TransactionCategory = string;
