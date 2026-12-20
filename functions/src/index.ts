import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { setGlobalOptions } from 'firebase-functions/v2';
import { beforeUserCreated, beforeUserSignedIn, HttpsError } from 'firebase-functions/v2/identity';
import { decideAccess, parseAccessList, type Role } from './access.js';

setGlobalOptions({ region: 'me-west1' });
initializeApp();

interface BlockingUser {
  email?: string;
  emailVerified: boolean;
}

// Read on every call (sign-ins are rare), so edits to config/access apply without a deploy.
async function requireRole(user: BlockingUser | undefined): Promise<Role> {
  const snapshot = await getFirestore().doc('config/access').get();
  const { list, invalidEntries } = parseAccessList(snapshot.data());
  if (invalidEntries.length > 0) {
    logger.warn('config/access has entries with an unknown role; they are ignored', { invalidEntries });
  }
  const decision = decideAccess(list, user ?? { emailVerified: false });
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

// Runs on every sign-in, so removing an email blocks its next sign-in, and a role
// change in config/access reaches the token. The claim is stored on the account and
// carried by every ID token, which is what security rules and the dashboard read.
export const allowListedSignIn = beforeUserSignedIn(async (event) => {
  const role = await requireRole(event.data);
  return { customClaims: { role } };
});
