// Stable IDs stored in Firestore; display labels belong to the UI. Renaming one
// orphans every transaction already stored with it, so add new IDs instead.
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

export type TransactionCategory = (typeof TRANSACTION_CATEGORIES)[number];
