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

// Read on every call (sign-ins are rare), so access changes apply without a deploy.
async function requireRole(user: BlockingUser | undefined): Promise<Role> {
  const decision = decideAccess(user ?? { emailVerified: false }, await storedRole(user?.email));
  if (!decision.allowed) {
    logger.warn('Sign-in refused', { email: user?.email, reason: decision.reason });
    throw new HttpsError('permission-denied', 'This account is not authorized.');
  }
  return decision.role;
}

// Refusing here means no Auth account is ever created for an unlisted email.
export const allowListedSignUp = beforeUserCreated(async (event) => {
  await requireRole(event.data);
});

// Runs on every sign-in, so a removed email cannot sign in again, and the claim always
// matches allowed_users. The claim is stored on the account and carried by every ID
// token, which is what security rules and the dashboard read.
export const allowListedSignIn = beforeUserSignedIn(async (event) => {
  const role = await requireRole(event.data);
  return { customClaims: { role } };
});
