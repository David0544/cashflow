// Pure session logic: no Firebase or React imports, so it is unit-tested in Node.

import { ROLES, type Role } from '../../../functions/src/users/api.js';

export type { Role };

/** The signed-in person as the screens need them. */
export interface SignedInUser {
  uid: string;
  displayName: string;
  email: string;
  role: Role;
}

/** Everything the app can be in, from the user's point of view; App.tsx picks a screen per status. */
export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: SignedInUser }
  // Signed in to an account without a usable role claim, e.g. one an admin created
  // without a role. Security rules deny such accounts all data as well.
  | { status: 'noAccess'; email: string };

/** Reads the `role` custom claim from a token; undefined when it is missing or unknown. */
export function roleFromClaims(claims: Record<string, unknown>): Role | undefined {
  const role = claims.role;
  return typeof role === 'string' && (ROLES as readonly string[]).includes(role) ? (role as Role) : undefined;
}

/** Turns a Firebase user and its token claims into a Session. */
export function toSession(
  user: { uid: string; displayName: string | null; email: string | null } | null,
  claims: Record<string, unknown>
): Session {
  if (!user) {
    return { status: 'signedOut' };
  }
  const email = user.email ?? '';
  const role = roleFromClaims(claims);
  if (!role) {
    return { status: 'noAccess', email };
  }
  return { status: 'signedIn', user: { uid: user.uid, displayName: user.displayName || email, email, role } };
}

/** Whether the user may change things (approve, edit); viewers only read. */
export function canEdit(user: SignedInUser): boolean {
  return user.role === 'admin';
}

/** Why a sign-in failed; the sign-in screen shows it in the language (`signIn.problems`). */
export type SignInProblem = 'popupBlocked' | 'userDisabled' | 'network' | 'notAuthorized' | 'failed';

/**
 * Why a sign-in failed, or undefined when there is nothing to show (the user closed the
 * popup). A code, not text: sign-in happens before the user's language is known. A refusal
 * by the sign-up blocking function arrives as a generic internal error whose message
 * mentions the blocking function.
 */
export function signInProblem(error: { code?: string; message?: string }): SignInProblem | undefined {
  switch (error.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return undefined;
    case 'auth/popup-blocked':
      return 'popupBlocked';
    case 'auth/user-disabled':
      return 'userDisabled';
    case 'auth/network-request-failed':
      return 'network';
  }
  if (error.message?.includes('BLOCKING_FUNCTION') || error.message?.includes('not authorized')) {
    return 'notAuthorized';
  }
  return 'failed';
}
