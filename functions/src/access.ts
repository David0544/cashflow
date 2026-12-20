// Pure access rules used by the blocking functions in index.ts. No Firebase imports,
// so everything here is unit-tested in access.test.ts.

/**
 * Dashboard roles: `admin` can view and change things, `viewer` can only view.
 * Kept in sync by hand with dashboard/src/auth/session.ts: functions deploy from their
 * own folder, so they cannot import the shared workspace package.
 */
export const ROLES = ['admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

/** Result of an access check: the role to grant, or why the sign-in is refused (for logs). */
export type AccessDecision =
  | { allowed: true; role: Role }
  | { allowed: false; reason: string };

/** True when the value is one of the known roles, matched exactly (case-sensitive). */
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/**
 * Decides whether a user may sign in to an existing account. Access is the account's
 * `role` custom claim, set only by an admin when the account is created ahead of time
 * (ADR-008). Refuses accounts with an unverified email or without a known role.
 */
export function decideSignIn(user: {
  emailVerified: boolean;
  customClaims?: Record<string, unknown>;
}): AccessDecision {
  // An unverified address could have been typed by anyone; Google accounts are always verified.
  if (!user.emailVerified) {
    return { allowed: false, reason: 'email not verified' };
  }
  const role = user.customClaims?.role;
  return isRole(role) ? { allowed: true, role } : { allowed: false, reason: 'account has no role' };
}
