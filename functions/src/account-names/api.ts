// Contract of the admin-only function that names scraped accounts and cards, shared with
// the dashboard (dashboard/src/admin imports it). Kept free of imports so either side can
// compile it.

/** Firestore collection of scraped accounts and cards; the scraper writes it with merges. */
export const ACCOUNTS_COLLECTION = 'accounts';

/** Longest display name accepted, so it fits a table cell. */
export const DISPLAY_NAME_MAX = 40;

export interface RenameAccountRequest {
  /** Document id in `accounts`, e.g. "cal_6119". */
  accountId: string;
  /** New display name; empty clears it, so the account shows by login and digits again. */
  displayName: string;
}

export const ACCOUNT_NAME_FUNCTIONS = {
  rename: 'renameAccount'
} as const;
