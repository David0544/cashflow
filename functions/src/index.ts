// Cloud Functions entry point (me-west1).
//
// Dashboard access (ADR-008): an admin creates each allowed user's account ahead of time
// with a `role` custom claim, and Google sign-in attaches to it on first use. The only
// gate needed at sign-in is refusing accounts that a sign-in would create. Suspending a
// user is Auth's own Disable switch, which Firebase enforces without code.
import './setup.js';
import * as logger from 'firebase-functions/logger';
import { beforeUserCreated, HttpsError } from 'firebase-functions/v2/identity';

/**
 * Identity Platform blocking function: runs before Firebase creates an account from a
 * sign-in, and always refuses, so an email without a pre-created account never gets one.
 * Accounts created by an admin (Admin SDK or Firebase CLI) do not pass through here.
 */
export const refuseSignUp = beforeUserCreated((event) => {
  logger.warn('Sign-up refused', { email: event.data?.email });
  throw new HttpsError('permission-denied', 'This account is not authorized.');
});

export { addUser, deleteUser, listUsers, setUserDisabled, setUserRole } from './users/handlers.js';
export { recordBuild } from './system/handlers.js';
export {
  addCredential,
  listCredentials,
  removeCredential,
  revealCredential,
  updateCredential
} from './credentials/handlers.js';
export { requestScrape, requestTrust, scheduledScrape, submitTrustCode } from './commands/handlers.js';
export { renameAccount } from './account-names/handlers.js';
export { categorizeOnScrapeEnd, categorizeSelected, editRules, resetCategory, setCategory } from './categorization/handlers.js';
export { editCategories } from './categorization/categories-handlers.js';
export { setNote } from './notes/handlers.js';
export { setLanguage } from './preferences/handlers.js';
