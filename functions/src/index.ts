// Cloud Functions entry point (deployed to me-west1). Exports the two Identity Platform
// blocking functions that limit dashboard sign-in to emails listed in `allowed_users`.
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { setGlobalOptions } from 'firebase-functions/v2';
import { beforeUserCreated, beforeUserSignedIn, HttpsError } from 'firebase-functions/v2/identity';
import { ALLOWED_USERS, decideAccess, normalizeEmail, parseAllowedUser, type Role } from './access.js';

setGlobalOptions({ region: 'me-west1' });
initializeApp();

interface BlockingUser {
  email?: string;
  emailVerified: boolean;
}

/**
 * Looks up the role stored for an email in `allowed_users`. Returns undefined when the
 * email is missing, has no document, or the document's role is unknown (logged, since
 * that usually means a typo in the console).
 */
async function storedRole(email: string | undefined): Promise<Role | undefined> {
  if (!email) {
    return undefined;
  }
  const snapshot = await getFirestore().collection(ALLOWED_USERS).doc(normalizeEmail(email)).get();
  const role = parseAllowedUser(snapshot.data());
  if (snapshot.exists && !role) {
    logger.warn('allowed_users entry has an unknown role; treated as not allowed', { email });
  }
  return role;
}

/**
 * Returns the role for a signing-in user, or throws `permission-denied`, which makes
 * Firebase abort the sign-up or sign-in. Reads Firestore on every call (sign-ins are
 * rare), so access changes apply without a deploy. Refusals are logged with the reason.
 */
async function requireRole(user: BlockingUser | undefined): Promise<Role> {
  const decision = decideAccess(user ?? { emailVerified: false }, await storedRole(user?.email));
  if (!decision.allowed) {
    logger.warn('Sign-in refused', { email: user?.email, reason: decision.reason });
    throw new HttpsError('permission-denied', 'This account is not authorized.');
  }
  return decision.role;
}

/**
 * Runs before Firebase creates an account (a user's first sign-in). Refuses emails not in
 * `allowed_users`, so no Auth account is ever created for them.
 */
export const allowListedSignUp = beforeUserCreated(async (event) => {
  await requireRole(event.data);
});

/**
 * Runs before every sign-in, including the first. Refuses emails no longer in
 * `allowed_users`, and otherwise writes the stored role to the account as the `role`
 * custom claim. Every ID token then carries it, which is what security rules and the
 * dashboard read. A session that is already open is not re-checked; see
 * scripts/revoke-access.ts.
 */
export const allowListedSignIn = beforeUserSignedIn(async (event) => {
  const role = await requireRole(event.data);
  return { customClaims: { role } };
});
