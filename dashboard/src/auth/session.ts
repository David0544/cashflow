// Pure session logic: no Firebase or React imports, so it is unit-tested in Node.

// Roles live in each account's `role` custom claim, set by an admin (ADR-008).
export const ROLES = ['admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export interface SignedInUser {
  displayName: string;
  email: string;
  role: Role;
}

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'signedIn'; user: SignedInUser }
  // Signed in to an account without a usable role claim, e.g. one an admin created
  // without a role. Security rules deny such accounts all data as well.
  | { status: 'noAccess'; email: string };

export function roleFromClaims(claims: Record<string, unknown>): Role | undefined {
  const role = claims.role;
  return typeof role === 'string' && (ROLES as readonly string[]).includes(role) ? (role as Role) : undefined;
}

export function toSession(
  user: { displayName: string | null; email: string | null } | null,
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
  return { status: 'signedIn', user: { displayName: user.displayName || email, email, role } };
}

export function canEdit(user: SignedInUser): boolean {
  return user.role === 'admin';
}

/**
 * Message to show after a failed sign-in, or undefined when there is nothing to show
 * (the user closed the popup). A refusal by the sign-up blocking function arrives as a
 * generic internal error whose message mentions the blocking function.
 */
export function describeSignInError(error: { code?: string; message?: string }): string | undefined {
  switch (error.code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return undefined;
    case 'auth/popup-blocked':
      return 'The browser blocked the sign-in window. Allow popups for this site and try again.';
    case 'auth/user-disabled':
      return 'This account is disabled. Ask the admin to enable it.';
    case 'auth/network-request-failed':
      return 'Network error. Check the connection and try again.';
  }
  if (error.message?.includes('BLOCKING_FUNCTION') || error.message?.includes('not authorized')) {
    return 'This Google account is not authorized to use Cashflow.';
  }
  return 'Sign-in failed. Please try again.';
}
