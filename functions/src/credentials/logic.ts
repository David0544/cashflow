// Pure rules for managing account credentials (bank and card logins): the stored list's shape, request parsing, and
// the add / update / remove changes. No Google Cloud imports; tested in logic.test.ts.
//
// Error messages name fields and accounts but never echo a credential value.
import {
  BANK_COMPANIES,
  type AddCredentialRequest,
  type CredentialSummary,
  type BankCompany,
  type RemoveCredentialRequest,
  type UpdateCredentialRequest
} from './api.js';
import { RequestError } from '../admin-access.js';

/**
 * One entry of the BANK_CREDENTIALS secret, as the scraper reads it
 * (scraper-service/src/config.ts). Other fields, such as `invertSign`, are kept as stored.
 */
export interface StoredAccount {
  id: string;
  companyId: string;
  credentials: Record<string, string>;
  [field: string]: unknown;
}

/**
 * Becomes part of Firestore document ids (`<id>_<accountNumber>`, scrape_state/<id>), so
 * only characters that are safe there and readable in the console.
 */
const ACCOUNT_ID_PATTERN = /^[a-z0-9_]{2,40}$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The company's entry in BANK_COMPANIES, or undefined for one the Admin tab does not offer. */
export function findCompany(companyId: string): BankCompany | undefined {
  return BANK_COMPANIES.find((company) => company.id === companyId);
}

/**
 * Parses the secret's JSON. Throws a plain Error (a server-side fault, not the caller's)
 * when it does not have the shape the scraper expects.
 */
export function parseStoredAccounts(raw: string): StoredAccount[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('BANK_CREDENTIALS is not valid JSON');
  }
  if (!isPlainObject(parsed) || !Array.isArray(parsed.accounts)) {
    throw new Error('BANK_CREDENTIALS must contain an accounts array');
  }
  return parsed.accounts.map((entry: unknown, index: number) => {
    if (
      !isPlainObject(entry) ||
      typeof entry.id !== 'string' ||
      typeof entry.companyId !== 'string' ||
      !isPlainObject(entry.credentials)
    ) {
      throw new Error(`BANK_CREDENTIALS accounts[${index}] needs id, companyId and credentials`);
    }
    return entry as StoredAccount;
  });
}

/** The secret's JSON for a list of accounts. */
export function serializeAccounts(accounts: StoredAccount[]): string {
  return JSON.stringify({ accounts }, null, 2);
}

/** Hides all but the last 3 characters; short values are hidden entirely. */
export function maskValue(value: string): string {
  return value.length > 4 ? `••••${value.slice(-3)}` : '••••';
}

/** The row the Admin tab shows: no password, login masked. */
export function toCredentialSummary(account: StoredAccount): CredentialSummary {
  const company = findCompany(account.companyId);
  const loginKey = company?.fields.find((field) => !field.secret)?.key;
  const login = loginKey ? account.credentials[loginKey] : undefined;
  return {
    id: account.id,
    companyId: account.companyId,
    companyName: company?.name ?? account.companyId,
    maskedLogin: typeof login === 'string' ? maskValue(login) : '••••'
  };
}

function asObject(data: unknown): Record<string, unknown> {
  if (!isPlainObject(data)) {
    throw new RequestError('invalid-argument', 'Request body must be an object.');
  }
  return data;
}

/** True for a string that is a valid account name (see ACCOUNT_ID_PATTERN). */
export function isAccountId(value: unknown): value is string {
  return typeof value === 'string' && ACCOUNT_ID_PATTERN.test(value);
}

function readAccountId(body: Record<string, unknown>): string {
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!ACCOUNT_ID_PATTERN.test(id)) {
    throw new RequestError(
      'invalid-argument',
      'Account name must be 2–40 characters: lowercase letters, digits and _.'
    );
  }
  return id;
}

/**
 * Reads the credentials map. Keys must belong to the company; non-secret values are
 * trimmed, passwords kept exactly as typed. `requireAll` is set when adding an account.
 */
function readCredentials(
  value: unknown,
  company: BankCompany,
  requireAll: boolean
): Record<string, string> {
  if (!isPlainObject(value)) {
    throw new RequestError('invalid-argument', 'credentials must be an object.');
  }
  const credentials: Record<string, string> = {};
  for (const [key, raw] of Object.entries(value)) {
    const field = company.fields.find((candidate) => candidate.key === key);
    if (!field) {
      throw new RequestError('invalid-argument', `${company.name} has no login field "${key}".`);
    }
    const text = typeof raw === 'string' ? (field.secret ? raw : raw.trim()) : '';
    if (text === '') {
      throw new RequestError('invalid-argument', `${field.label} must not be empty.`);
    }
    credentials[key] = text;
  }
  if (requireAll) {
    const missing = company.fields.filter((field) => !(field.key in credentials));
    if (missing.length > 0) {
      throw new RequestError('invalid-argument', `Missing: ${missing.map((field) => field.label).join(', ')}.`);
    }
  } else if (Object.keys(credentials).length === 0) {
    throw new RequestError('invalid-argument', 'Enter at least one field to change.');
  }
  return credentials;
}

/** Validates an addCredential request: a valid name, an offered company, every login field. */
export function parseAddRequest(data: unknown): AddCredentialRequest {
  const body = asObject(data);
  const id = readAccountId(body);
  const company = typeof body.companyId === 'string' ? findCompany(body.companyId) : undefined;
  if (!company) {
    throw new RequestError('invalid-argument', 'Choose a bank or card company.');
  }
  return { id, companyId: company.id, credentials: readCredentials(body.credentials, company, true) };
}

/**
 * Validates an updateCredential request. The fields are checked against the account's
 * company, so it needs the stored list; also checks the account exists.
 */
export function parseUpdateLoginRequest(data: unknown, accounts: StoredAccount[]): UpdateCredentialRequest {
  const body = asObject(data);
  const account = findAccount(accounts, readAccountId(body));
  const company = findCompany(account.companyId);
  if (!company) {
    throw new RequestError('failed-precondition', `${account.companyId} logins cannot be edited here.`);
  }
  return { id: account.id, credentials: readCredentials(body.credentials, company, false) };
}

/** Validates a request that names one account (remove, reveal). */
export function parseAccountIdRequest(data: unknown): RemoveCredentialRequest {
  return { id: readAccountId(asObject(data)) };
}

function findAccount(accounts: StoredAccount[], id: string): StoredAccount {
  const account = accounts.find((candidate) => candidate.id === id);
  if (!account) {
    throw new RequestError('not-found', `There is no account named ${id}.`);
  }
  return account;
}

/** One account's stored login fields, passwords included, for revealCredential. */
export function loginOf(accounts: StoredAccount[], id: string): Record<string, string> {
  return { ...findAccount(accounts, id).credentials };
}

/** The list with a new account appended. Names are unique: they key the account's data. */
export function addAccount(accounts: StoredAccount[], request: AddCredentialRequest): StoredAccount[] {
  if (accounts.some((account) => account.id === request.id)) {
    throw new RequestError('already-exists', `An account named ${request.id} already exists.`);
  }
  return [...accounts, { id: request.id, companyId: request.companyId, credentials: request.credentials }];
}

/** The list with the given login fields replaced on one account; other fields stay as stored. */
export function updateLogin(accounts: StoredAccount[], request: UpdateCredentialRequest): StoredAccount[] {
  findAccount(accounts, request.id);
  return accounts.map((account) =>
    account.id === request.id
      ? { ...account, credentials: { ...account.credentials, ...request.credentials } }
      : account
  );
}

/**
 * The list without one account. Refuses to remove the last one: the scraper treats an
 * empty list as a broken secret and every run would fail. Data already scraped for the
 * account stays in Firestore.
 */
export function removeAccount(accounts: StoredAccount[], id: string): StoredAccount[] {
  findAccount(accounts, id);
  if (accounts.length === 1) {
    throw new RequestError('failed-precondition', 'Add another account before removing the last one.');
  }
  return accounts.filter((account) => account.id !== id);
}
