// Admin-only callable functions behind the dashboard's Admin tab. Each one checks the
// caller, parses the request with the pure rules in logic.ts, then calls Firebase Auth.
import '../setup.js';
import { getAuth } from 'firebase-admin/auth';
import { HttpsError } from 'firebase-functions/v2/https';
import { adminCallable } from '../admin-callable.js';
import type { UserSummary } from './api.js';
import {
  assertNotSelf,
  normalizeEmail,
  parseAddUser,
  parseDeleteUser,
  parseSetUserDisabled,
  parseSetUserRole,
  toUserSummary
} from './logic.js';

/** Lists every account with its role and status, sorted by email. */
export const listUsers = adminCallable(async (): Promise<UserSummary[]> => {
  // One page holds 1000 accounts, far beyond a household dashboard.
  const { users } = await getAuth().listUsers(1000);
  return users.map(toUserSummary).sort((a, b) => a.email.localeCompare(b.email));
});

/**
 * Creates an account for the email with the role claim and no sign-in method; Google
 * sign-in attaches to it on first use. Refuses an email that already has an account.
 */
export const addUser = adminCallable(async (data): Promise<UserSummary> => {
  const { email, role } = parseAddUser(data);
  const auth = getAuth();
  try {
    const user = await auth.createUser({ email, emailVerified: true });
    await auth.setCustomUserClaims(user.uid, { role });
    return toUserSummary({ ...user, customClaims: { role } });
  } catch (error) {
    if ((error as { code?: string }).code === 'auth/email-already-exists') {
      throw new HttpsError('already-exists', `${normalizeEmail(email)} already has an account.`);
    }
    throw error;
  }
});

/**
 * Changes a user's role. The claim reaches their dashboard at the next token refresh
 * (within an hour, or at once after signing out and in); admin-only functions see it
 * immediately because they read the account, not the token.
 */
export const setUserRole = adminCallable(async (data, callerUid): Promise<UserSummary> => {
  const { uid, role } = parseSetUserRole(data);
  assertNotSelf(callerUid, uid);
  const auth = getAuth();
  const user = await auth.getUser(uid);
  const customClaims = { ...user.customClaims, role };
  await auth.setCustomUserClaims(uid, customClaims);
  return toUserSummary({ ...user, customClaims });
});

/**
 * Disables or re-enables a user. Firebase refuses sign-in to a disabled account, and an
 * open session ends within an hour, when its token can no longer refresh.
 */
export const setUserDisabled = adminCallable(async (data, callerUid): Promise<UserSummary> => {
  const { uid, disabled } = parseSetUserDisabled(data);
  assertNotSelf(callerUid, uid);
  return toUserSummary(await getAuth().updateUser(uid, { disabled }));
});

/** Deletes a user's account. Adding the email again later creates a fresh account. */
export const deleteUser = adminCallable(async (data, callerUid): Promise<void> => {
  const { uid } = parseDeleteUser(data);
  assertNotSelf(callerUid, uid);
  await getAuth().deleteUser(uid);
});
