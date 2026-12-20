// Kept in sync by hand with dashboard/src/auth/session.ts: functions deploy from their
// own folder, so they cannot import the shared workspace package.
export const ROLES = ['admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export const ALLOWED_USERS = 'allowed_users';

export type AccessDecision =
  | { allowed: true; role: Role }
  | { allowed: false; reason: string };

// Document IDs in `allowed_users` are normalized emails. Google may report an address
// with different casing than the one that was added.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

// An unknown or missing role reads as "not allowed" rather than being guessed.
export function parseAllowedUser(data: unknown): Role | undefined {
  const role = (data as { role?: unknown } | undefined)?.role;
  return isRole(role) ? role : undefined;
}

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
