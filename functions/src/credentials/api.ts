// Contract of the admin-only account credential functions, shared with the dashboard
// (dashboard/src/admin imports it). Kept free of imports so either side can compile it.
//
// Lists carry logins masked and never a password; a full login leaves the server only
// through revealCredential, one account at a time, when an admin asks for it.

/** One login field a bank's sign-in form asks for. */
export interface LoginField {
  /** Key israeli-bank-scrapers expects in `credentials`. */
  key: string;
  label: string;
  /** Typed into a password input, masked by default; never in the account list. */
  secret: boolean;
}

export interface BankCompany {
  /** israeli-bank-scrapers CompanyTypes value. */
  id: string;
  name: string;
  fields: readonly LoginField[];
}

const PASSWORD: LoginField = { key: 'password', label: 'Password', secret: true };
const USERNAME: LoginField = { key: 'username', label: 'Username', secret: false };
const ID_NUMBER: LoginField = { key: 'id', label: 'ID number', secret: false };

/**
 * Banks and cards the Admin tab can add, with the login fields each needs. Copied from
 * israeli-bank-scrapers' SCRAPERS table, which the functions cannot import (it pulls in
 * Puppeteer); scraper-service/src/bank-companies.test.ts fails when the two drift apart.
 * One Zero is left out: its login needs a one-time SMS code, which an unattended scrape
 * cannot type.
 */
export const BANK_COMPANIES: readonly BankCompany[] = [
  { id: 'hapoalim', name: 'Bank Hapoalim', fields: [{ key: 'userCode', label: 'User code', secret: false }, PASSWORD] },
  { id: 'leumi', name: 'Bank Leumi', fields: [USERNAME, PASSWORD] },
  { id: 'mizrahi', name: 'Mizrahi Bank', fields: [USERNAME, PASSWORD] },
  { id: 'discount', name: 'Discount Bank', fields: [ID_NUMBER, PASSWORD, { key: 'num', label: 'Code', secret: false }] },
  { id: 'mercantile', name: 'Mercantile Bank', fields: [ID_NUMBER, PASSWORD, { key: 'num', label: 'Code', secret: false }] },
  { id: 'otsarHahayal', name: 'Bank Otsar Hahayal', fields: [USERNAME, PASSWORD] },
  { id: 'beinleumi', name: 'Beinleumi', fields: [USERNAME, PASSWORD] },
  { id: 'massad', name: 'Massad', fields: [USERNAME, PASSWORD] },
  { id: 'union', name: 'Union', fields: [USERNAME, PASSWORD] },
  {
    id: 'yahav',
    name: 'Bank Yahav',
    fields: [USERNAME, { key: 'nationalID', label: 'ID number', secret: false }, PASSWORD]
  },
  { id: 'max', name: 'Max', fields: [USERNAME, PASSWORD] },
  { id: 'visaCal', name: 'Visa Cal', fields: [USERNAME, PASSWORD] },
  { id: 'leumiCard', name: 'Leumi Card', fields: [USERNAME, PASSWORD] },
  {
    id: 'isracard',
    name: 'Isracard',
    fields: [ID_NUMBER, { key: 'card6Digits', label: 'Card last 6 digits', secret: false }, PASSWORD]
  },
  {
    id: 'amex',
    name: 'Amex',
    fields: [ID_NUMBER, { key: 'card6Digits', label: 'Card last 6 digits', secret: false }, PASSWORD]
  },
  { id: 'beyahadBishvilha', name: 'Beyahad Bishvilha', fields: [ID_NUMBER, PASSWORD] },
  { id: 'behatsdaa', name: 'Behatsdaa', fields: [ID_NUMBER, PASSWORD] },
  { id: 'pagi', name: 'Pagi', fields: [USERNAME, PASSWORD] }
];

/** One account as the Admin tab lists it: no password, and the login masked. */
export interface CredentialSummary {
  /** The account's name; also the prefix of its Firestore document ids, so it never changes. */
  id: string;
  companyId: string;
  /** Display name, or the companyId when the bank is not in BANK_COMPANIES. */
  companyName: string;
  /** First non-secret login field with all but its last 3 characters hidden, e.g. "••••821". */
  maskedLogin: string;
}

export interface AddCredentialRequest {
  id: string;
  companyId: string;
  /** Every login field of the company, by key. */
  credentials: Record<string, string>;
}

export interface UpdateCredentialRequest {
  id: string;
  /** Fields to replace; a field left out keeps its stored value. */
  credentials: Record<string, string>;
}

export interface RemoveCredentialRequest {
  id: string;
}

export interface RevealCredentialRequest {
  id: string;
}

/** Every stored login field of the account, by key, passwords included. */
export type RevealCredentialResponse = Record<string, string>;

/** Names of the deployed callable functions, as the dashboard calls them. */
export const CREDENTIAL_FUNCTIONS = {
  list: 'listCredentials',
  add: 'addCredential',
  updateLogin: 'updateCredential',
  remove: 'removeCredential',
  reveal: 'revealCredential'
} as const;
