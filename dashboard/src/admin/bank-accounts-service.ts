// The only module that calls the bank account functions; UI code goes through it.
import { httpsCallable } from 'firebase/functions';
import {
  BANK_ACCOUNT_FUNCTIONS,
  type AddBankAccountRequest,
  type BankAccountSummary,
  type RemoveBankAccountRequest,
  type RevealBankLoginRequest,
  type RevealBankLoginResponse,
  type UpdateBankLoginRequest
} from '../../../functions/src/bank-accounts/api.js';
import { functions } from '../firebase/app.js';

async function call<Req, Res>(name: string, data: Req): Promise<Res> {
  const result = await httpsCallable<Req, Res>(functions, name)(data);
  return result.data;
}

/** The accounts the scraper logs in to, logins masked, passwords never included. */
export const fetchBankAccounts = () => call<undefined, BankAccountSummary[]>(BANK_ACCOUNT_FUNCTIONS.list, undefined);
/** Adds an account with its full login; the next scrape includes it. */
export const addBankAccount = (request: AddBankAccountRequest) =>
  call<AddBankAccountRequest, BankAccountSummary>(BANK_ACCOUNT_FUNCTIONS.add, request);
/** Replaces the given login fields of an account. */
export const updateBankLogin = (request: UpdateBankLoginRequest) =>
  call<UpdateBankLoginRequest, BankAccountSummary>(BANK_ACCOUNT_FUNCTIONS.updateLogin, request);
/** Removes an account from scraping; its data already in Firestore stays. */
export const removeBankAccount = (request: RemoveBankAccountRequest) =>
  call<RemoveBankAccountRequest, void>(BANK_ACCOUNT_FUNCTIONS.remove, request);
/** One account's full login, passwords included; the function logs every call. */
export const revealBankLogin = (request: RevealBankLoginRequest) =>
  call<RevealBankLoginRequest, RevealBankLoginResponse>(BANK_ACCOUNT_FUNCTIONS.reveal, request);
