import { describe, expect, it } from 'vitest';
import { canEdit, describeSignInError, roleFromClaims, toSession } from './session.js';

describe('roleFromClaims', () => {
  it('accepts the known roles', () => {
    expect(roleFromClaims({ role: 'admin' })).toBe('admin');
    expect(roleFromClaims({ role: 'viewer' })).toBe('viewer');
  });

  it.each([{}, { role: 'Admin' }, { role: 1 }, { role: null }])('rejects %j', (claims) => {
    expect(roleFromClaims(claims)).toBeUndefined();
  });
});

describe('toSession', () => {
  const user = { uid: 'u1', displayName: 'Dana', email: 'dana@gmail.com' };

  it('is signed out without a user', () => {
    expect(toSession(null, {})).toEqual({ status: 'signedOut' });
  });

  it('is signed in with a valid role', () => {
    expect(toSession(user, { role: 'viewer' })).toEqual({
      status: 'signedIn',
      user: { uid: 'u1', displayName: 'Dana', email: 'dana@gmail.com', role: 'viewer' }
    });
  });

  it('has no access without a role claim', () => {
    expect(toSession(user, {})).toEqual({ status: 'noAccess', email: 'dana@gmail.com' });
  });

  it('falls back to the email when there is no display name', () => {
    const session = toSession({ uid: 'u1', displayName: null, email: 'dana@gmail.com' }, { role: 'admin' });
    expect(session).toMatchObject({ user: { displayName: 'dana@gmail.com' } });
  });
});

describe('canEdit', () => {
  it('allows only admins', () => {
    expect(canEdit({ uid: 'a', displayName: 'a', email: 'a', role: 'admin' })).toBe(true);
    expect(canEdit({ uid: 'v', displayName: 'v', email: 'v', role: 'viewer' })).toBe(false);
  });
});

describe('describeSignInError', () => {
  it('stays silent when the user closes the popup', () => {
    expect(describeSignInError({ code: 'auth/popup-closed-by-user' })).toBeUndefined();
  });

  it('explains a disabled account', () => {
    expect(describeSignInError({ code: 'auth/user-disabled' })).toBe('This account is disabled. Ask the admin to enable it.');
  });

  it('explains a refusal by the blocking functions', () => {
    const message = describeSignInError({
      code: 'auth/internal-error',
      message: 'Firebase: HTTP Cloud Function returned an error: {"error":{"message":"BLOCKING_FUNCTION_ERROR_RESPONSE"}}'
    });
    expect(message).toBe('This Google account is not authorized to use Cashflow.');
  });

  it('gives a generic message otherwise', () => {
    expect(describeSignInError({ code: 'auth/unknown' })).toBe('Sign-in failed. Please try again.');
  });
});
