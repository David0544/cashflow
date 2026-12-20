// Pure access rules used by the blocking functions in index.ts. No Firebase imports,
// so everything here is unit-tested in access.test.ts.

/**
 * Dashboard roles: `admin` can view and change things, `viewer` can only view.
 * Kept in sync by hand with dashboard/src/auth/session.ts: functions deploy from their
 * own folder, so they cannot import the shared workspace package.
 */
export const ROLES = ['admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

/** Firestore collection of who may sign in: one document per email, `{ role }`. */
export const ALLOWED_USERS = 'allowed_users';

/** Result of an access check: the role to grant, or why the sign-in is refused (for logs). */
export type AccessDecision =
  | { allowed: true; role: Role }
  | { allowed: false; reason: string };

/**
 * Trims and lowercases an email. Document IDs in `allowed_users` use this form, because
 * Google may report an address with different casing than the one that was added.
 */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** True when the value is one of the known roles, matched exactly (case-sensitive). */
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/**
 * Reads the role from an `allowed_users` document's data. Returns undefined for a missing
 * document, a missing field or an unknown value, which callers treat as "not allowed"
 * rather than guessing a role.
 */
export function parseAllowedUser(data: unknown): Role | undefined {
  const role = (data as { role?: unknown } | undefined)?.role;
  return isRole(role) ? role : undefined;
}

/**
 * Decides whether a signing-in user may enter, given the role stored for their email.
 * Refuses accounts without an email, with an unverified email, or without a stored role;
 * otherwise grants the stored role.
 */
export function decideAccess(
  user: { email?: string; emailVerified: boolean },
  storedRole: Role | undefined
): AccessDecision {
  if (!user.email) {
    return { allowed: false, reason: 'account has no email' };
  }
  // An unverified address could have been typed by anyone; Google accounts are always verified.
  if (!user.emailVerified) {
    return { allowed: false, reason: 'email not verified' };
  }
  return storedRole ? { allowed: true, role: storedRole } : { allowed: false, reason: 'email not on the access list' };
}
