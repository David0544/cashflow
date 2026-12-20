// Kept in sync by hand with dashboard/src/auth.ts: functions deploy from their own
// folder, so they cannot import the shared workspace package.
export const ROLES = ['admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

export type AccessList = ReadonlyMap<string, Role>;

export type AccessDecision =
  | { allowed: true; role: Role }
  | { allowed: false; reason: string };

// Google may report an address with different casing than the one typed into the list.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/**
 * Reads the `config/access` document: `{ users: { "<email>": "admin" | "viewer" } }`.
 * Entries with an unknown role are dropped rather than guessed, and a missing or
 * malformed document yields an empty list, so every mistake fails closed.
 */
export function parseAccessList(data: unknown): { list: AccessList; invalidEntries: string[] } {
  const list = new Map<string, Role>();
  const invalidEntries: string[] = [];
  const users = (data as { users?: unknown } | undefined)?.users;
  if (typeof users !== 'object' || users === null) {
    return { list, invalidEntries };
  }
  for (const [email, role] of Object.entries(users)) {
    if (isRole(role) && email.trim() !== '') {
      list.set(normalizeEmail(email), role);
    } else {
      invalidEntries.push(email);
    }
  }
  return { list, invalidEntries };
}

export function decideAccess(
  list: AccessList,
  user: { email?: string; emailVerified: boolean }
): AccessDecision {
  if (!user.email) {
    return { allowed: false, reason: 'account has no email' };
  }
  // An unverified address could have been typed by anyone; Google accounts are always verified.
  if (!user.emailVerified) {
    return { allowed: false, reason: 'email not verified' };
  }
  const role = list.get(normalizeEmail(user.email));
  return role ? { allowed: true, role } : { allowed: false, reason: 'email not on the access list' };
}
