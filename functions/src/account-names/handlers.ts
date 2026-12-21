// Admin-only naming of scraped accounts and cards. The scraper writes account documents
// with merges and never sets displayName, so a name set here survives every scrape.
import '../setup.js';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { RequestError } from '../admin-access.js';
import { adminCallable } from '../admin-callable.js';
import { ACCOUNTS_COLLECTION } from './api.js';
import { parseRenameAccount } from './logic.js';

/** Sets or clears an account's display name. Only existing accounts: a typo creates nothing. */
export const renameAccount = adminCallable(async (data, callerUid): Promise<void> => {
  const { accountId, displayName } = parseRenameAccount(data);
  const ref = getFirestore().collection(ACCOUNTS_COLLECTION).doc(accountId);
  if (!(await ref.get()).exists) {
    throw new RequestError('not-found', `There is no account ${accountId}.`);
  }
  await ref.update({ displayName: displayName ?? FieldValue.delete() });
  logger.info('Account renamed', { accountId, displayName, callerUid });
});
