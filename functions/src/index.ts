// Cloud Functions entry point (deployed to me-west1). Exports the two Identity Platform
// blocking functions that limit dashboard sign-in to accounts an admin created ahead of
// time with a `role` custom claim (ADR-008).
import * as logger from 'firebase-functions/logger';
import { setGlobalOptions } from 'firebase-functions/v2';
import { beforeUserCreated, beforeUserSignedIn, HttpsError } from 'firebase-functions/v2/identity';
import { decideSignIn } from './access.js';

setGlobalOptions({ region: 'me-west1' });

function refuse(email: string | undefined, reason: string): never {
  logger.warn('Sign-in refused', { email, reason });
  throw new HttpsError('permission-denied', 'This account is not authorized.');
}

/**
 * Runs before Firebase creates an account from a sign-in. Always refuses: allowed users'
 * accounts already exist (an admin creates them), so a sign-in that would create a new
 * account comes from an unlisted email, and no account is created for it. Accounts
 * created with the Admin SDK or the Firebase CLI do not trigger this function.
 */
export const refuseSignUp = beforeUserCreated((event) => {
  refuse(event.data?.email, 'no account was created for this email');
});

/**
 * Runs before every sign-in to an existing account. Allows it only when the account has
 * a valid `role` claim. Google sign-in attaches to the pre-created account with the same
 * email on first use. A session that is already open is not re-checked; see
 * scripts/revoke-access.ts.
 */
export const requireRoleOnSignIn = beforeUserSignedIn((event) => {
  const decision = decideSignIn({
    emailVerified: event.data?.emailVerified ?? false,
    customClaims: event.data?.customClaims
  });
  if (!decision.allowed) {
    refuse(event.data?.email, decision.reason);
  }
});
