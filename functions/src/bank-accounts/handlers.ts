// Admin-only callable functions behind the Admin tab's Bank accounts section. Each one
// checks the caller, works on the account list with the pure rules in logic.ts, and saves
// it through secret-store.ts. Logs name accounts, never credential values.
import '../setup.js';
import * as logger from 'firebase-functions/logger';
import { adminCallable } from '../admin-callable.js';
import type { BankAccountSummary, RevealBankLoginResponse } from './api.js';
import {
  addAccount,
  loginOf,
  parseAccountIdRequest,
  parseAddRequest,
  parseUpdateLoginRequest,
  removeAccount,
  toBankAccountSummary,
  updateLogin
} from './logic.js';
import { readAccounts, writeAccounts } from './secret-store.js';

/**
 * These functions run as their own service account, the only one besides the scraper's
 * allowed to read BANK_CREDENTIALS. The default account, which runs the other functions
 * and Cloud Build, gets no access. "name@" is Firebase's shorthand for an account in the
 * deploying project. Setup: docs/DEPLOYMENT.md, "Bank accounts service account".
 */
const RUN_AS = { serviceAccount: 'bank-accounts-fn@' };

/** Lists the accounts the scraper logs in to, sorted by name, with logins masked. */
export const listBankAccounts = adminCallable(async (): Promise<BankAccountSummary[]> => {
  const accounts = await readAccounts();
  return accounts.map(toBankAccountSummary).sort((a, b) => a.id.localeCompare(b.id));
}, RUN_AS);

/** Adds an account with its full login; the next scrape includes it. */
export const addBankAccount = adminCallable(async (data): Promise<BankAccountSummary> => {
  const request = parseAddRequest(data);
  const accounts = addAccount(await readAccounts(), request);
  await writeAccounts(accounts);
  logger.info('Bank account added', { id: request.id, companyId: request.companyId });
  return toBankAccountSummary(accounts.at(-1)!);
}, RUN_AS);

/** Replaces some or all login fields of an account, e.g. after a password change at the bank. */
export const updateBankLogin = adminCallable(async (data): Promise<BankAccountSummary> => {
  const current = await readAccounts();
  const request = parseUpdateLoginRequest(data, current);
  const accounts = updateLogin(current, request);
  await writeAccounts(accounts);
  logger.info('Bank login updated', { id: request.id, fields: Object.keys(request.credentials) });
  return toBankAccountSummary(accounts.find((account) => account.id === request.id)!);
}, RUN_AS);

/** Removes an account from scraping. Its transactions already in Firestore stay. */
export const removeBankAccount = adminCallable(async (data): Promise<void> => {
  const { id } = parseAccountIdRequest(data);
  await writeAccounts(removeAccount(await readAccounts(), id));
  logger.info('Bank account removed', { id });
}, RUN_AS);

/**
 * Returns one account's full login, passwords included, for the Show button. Separate
 * from the list so a password leaves the server only when an admin asks for it, and each
 * time is logged with who asked.
 */
export const revealBankLogin = adminCallable(async (data, callerUid): Promise<RevealBankLoginResponse> => {
  const { id } = parseAccountIdRequest(data);
  const login = loginOf(await readAccounts(), id);
  logger.info('Bank login revealed', { id, callerUid });
  return login;
}, RUN_AS);
