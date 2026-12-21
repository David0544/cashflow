// The only module that calls the account credential functions; UI code goes through it.
import { httpsCallable } from 'firebase/functions';
import {
  CREDENTIAL_FUNCTIONS,
  type AddCredentialRequest,
  type CredentialSummary,
  type RemoveCredentialRequest,
  type RevealCredentialRequest,
  type RevealCredentialResponse,
  type UpdateCredentialRequest
} from '../../../functions/src/credentials/api.js';
import { functions } from '../firebase/app.js';

async function call<Req, Res>(name: string, data: Req): Promise<Res> {
  const result = await httpsCallable<Req, Res>(functions, name)(data);
  return result.data;
}

/** The accounts the scraper logs in to, logins masked, passwords never included. */
export const fetchCredentials = () => call<undefined, CredentialSummary[]>(CREDENTIAL_FUNCTIONS.list, undefined);
/** Adds an account with its full login; the next scrape includes it. */
export const addCredential = (request: AddCredentialRequest) =>
  call<AddCredentialRequest, CredentialSummary>(CREDENTIAL_FUNCTIONS.add, request);
/** Replaces the given login fields of an account. */
export const updateCredential = (request: UpdateCredentialRequest) =>
  call<UpdateCredentialRequest, CredentialSummary>(CREDENTIAL_FUNCTIONS.updateLogin, request);
/** Removes an account from scraping; its data already in Firestore stays. */
export const removeCredential = (request: RemoveCredentialRequest) =>
  call<RemoveCredentialRequest, void>(CREDENTIAL_FUNCTIONS.remove, request);
/** One account's full login, passwords included; the function logs every call. */
export const revealCredential = (request: RevealCredentialRequest) =>
  call<RevealCredentialRequest, RevealCredentialResponse>(CREDENTIAL_FUNCTIONS.reveal, request);
