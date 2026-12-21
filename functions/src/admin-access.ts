// Pure checks shared by every admin-only callable function (users, system history, account credentials).
// No Firebase imports, so they are unit-tested in admin-access.test.ts.

/** A request the caller must fix; handlers turn it into an HttpsError with the same code. */
export class RequestError extends Error {
  constructor(
    readonly code: 'invalid-argument' | 'permission-denied' | 'failed-precondition' | 'not-found' | 'already-exists',
    message: string
  ) {
    super(message);
  }
}

/**
 * Throws unless the caller's current account is an enabled admin. Checked against the
 * account itself, not the token's copy of the claim, which can be up to an hour old: a
 * demoted or disabled admin loses access immediately.
 */
export function assertActiveAdmin(caller: { disabled: boolean; customClaims?: Record<string, unknown> }): void {
  if (caller.disabled || caller.customClaims?.role !== 'admin') {
    throw new RequestError('permission-denied', 'Only an admin can do this.');
  }
}
