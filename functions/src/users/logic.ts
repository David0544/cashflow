// Pure rules for user management: input parsing, permission checks and the shape sent to
// the dashboard. No Firebase imports, so all of it is unit-tested in logic.test.ts.
import {
  ROLES,
  type AddUserRequest,
  type DeleteUserRequest,
  type Role,
  type SetUserDisabledRequest,
  type SetUserRoleRequest,
  type UserSummary
} from './api.js';

/** A request the caller must fix; handlers turn it into an HttpsError with the same code. */
export class RequestError extends Error {
  constructor(
    readonly code: 'invalid-argument' | 'permission-denied' | 'failed-precondition',
    message: string
  ) {
    super(message);
  }
}

/** The parts of an Auth user record these rules read (matches firebase-admin's UserRecord). */
export interface AuthUserLike {
  uid: string;
  email?: string;
  displayName?: string;
  disabled: boolean;
  customClaims?: Record<string, unknown>;
  metadata: { creationTime: string; lastSignInTime?: string | null };
}

/** True when the value is exactly `admin` or `viewer`. */
export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Trims and lowercases, since Google may report an address with different casing. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Deliberately loose: it catches typos like a missing "@"; Google sign-in is the real check.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Callable data arrives as untyped JSON; every parser starts by checking it is an object. */
function asObject(data: unknown): Record<string, unknown> {
  if (typeof data !== 'object' || data === null) {
    throw new RequestError('invalid-argument', 'Request body must be an object.');
  }
  return data as Record<string, unknown>;
}

/** Reads a required, non-empty `uid` (the target account). */
function readUid(body: Record<string, unknown>): string {
  if (typeof body.uid !== 'string' || body.uid.trim() === '') {
    throw new RequestError('invalid-argument', 'uid is required.');
  }
  return body.uid;
}

/** Reads a required `role` that must be one of ROLES. */
function readRole(body: Record<string, unknown>): Role {
  if (!isRole(body.role)) {
    throw new RequestError('invalid-argument', `role must be one of: ${ROLES.join(', ')}.`);
  }
  return body.role;
}

/** Validates an addUser request: a plausible email (normalized) and a role. */
export function parseAddUser(data: unknown): AddUserRequest {
  const body = asObject(data);
  const email = typeof body.email === 'string' ? normalizeEmail(body.email) : '';
  if (!EMAIL_PATTERN.test(email)) {
    throw new RequestError('invalid-argument', 'A valid email is required.');
  }
  return { email, role: readRole(body) };
}

/** Validates a setUserRole request: target uid and new role. */
export function parseSetUserRole(data: unknown): SetUserRoleRequest {
  const body = asObject(data);
  return { uid: readUid(body), role: readRole(body) };
}

/** Validates a setUserDisabled request: target uid and true (disable) or false (enable). */
export function parseSetUserDisabled(data: unknown): SetUserDisabledRequest {
  const body = asObject(data);
  if (typeof body.disabled !== 'boolean') {
    throw new RequestError('invalid-argument', 'disabled must be true or false.');
  }
  return { uid: readUid(body), disabled: body.disabled };
}

/** Validates a deleteUser request: target uid. */
export function parseDeleteUser(data: unknown): DeleteUserRequest {
  return { uid: readUid(asObject(data)) };
}

/**
 * Throws unless the caller's current account is an enabled admin. Checked against the
 * account itself, not the token's copy of the claim, which can be up to an hour old: a
 * demoted or disabled admin loses access immediately.
 */
export function assertActiveAdmin(caller: Pick<AuthUserLike, 'disabled' | 'customClaims'>): void {
  if (caller.disabled || caller.customClaims?.role !== 'admin') {
    throw new RequestError('permission-denied', 'Only an admin can manage users.');
  }
}

/**
 * Admins cannot change, disable or delete their own account. Besides preventing a
 * self-lockout, it guarantees at least one admin always remains: the last admin can only
 * be changed by another admin, and there is none.
 */
export function assertNotSelf(callerUid: string, targetUid: string): void {
  if (callerUid === targetUid) {
    throw new RequestError('failed-precondition', 'You cannot change your own account.');
  }
}

/** Auth reports dates as strings like "Sun, 20 Dec 2026 10:00:00 GMT"; the dashboard gets ISO strings. */
function toIso(date: string | null | undefined): string | null {
  return date ? new Date(date).toISOString() : null;
}

/**
 * Converts an Auth user record into the row the Admin tab shows. Status: disabled wins;
 * otherwise active once the user has signed in at least once, invited before that.
 */
export function toUserSummary(user: AuthUserLike): UserSummary {
  const lastSignInAtIso = toIso(user.metadata.lastSignInTime);
  const role = user.customClaims?.role;
  return {
    uid: user.uid,
    email: user.email ?? '',
    displayName: user.displayName ?? null,
    role: isRole(role) ? role : null,
    status: user.disabled ? 'disabled' : lastSignInAtIso ? 'active' : 'invited',
    createdAtIso: toIso(user.metadata.creationTime) ?? '',
    lastSignInAtIso
  };
}
