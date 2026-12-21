// The only module that calls renameAccount; UI code goes through it. The accounts
// themselves are read live by home/home-service.ts.
import { httpsCallable } from 'firebase/functions';
import { ACCOUNT_NAME_FUNCTIONS, type RenameAccountRequest } from '../../../functions/src/account-names/api.js';
import { functions } from '../firebase/app.js';

/** Sets an account's display name; an empty name clears it. */
export async function renameAccount(request: RenameAccountRequest): Promise<void> {
  await httpsCallable<RenameAccountRequest, void>(functions, ACCOUNT_NAME_FUNCTIONS.rename)(request);
}
