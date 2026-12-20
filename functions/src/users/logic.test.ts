import { describe, expect, it } from 'vitest';
import {
  assertActiveAdmin,
  assertNotSelf,
  parseAddUser,
  parseDeleteUser,
  parseSetUserDisabled,
  parseSetUserRole,
  RequestError,
  toUserSummary,
  type AuthUserLike
} from './logic.js';

function codeOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    return error instanceof RequestError ? error.code : 'not a RequestError';
  }
  return undefined;
}

describe('parseAddUser', () => {
  it('normalizes the email and keeps the role', () => {
    expect(parseAddUser({ email: ' Family@Gmail.com ', role: 'viewer' })).toEqual({
      email: 'family@gmail.com',
      role: 'viewer'
    });
  });

  it.each([
    null,
    'x',
    { email: 'not-an-email', role: 'viewer' },
    { email: 'a@b.com', role: 'owner' },
    { role: 'viewer' }
  ])('rejects %j', (data) => {
    expect(codeOf(() => parseAddUser(data))).toBe('invalid-argument');
  });
});

describe('other request parsers', () => {
  it('read valid requests', () => {
    expect(parseSetUserRole({ uid: 'u1', role: 'admin' })).toEqual({ uid: 'u1', role: 'admin' });
    expect(parseSetUserDisabled({ uid: 'u1', disabled: true })).toEqual({ uid: 'u1', disabled: true });
    expect(parseDeleteUser({ uid: 'u1' })).toEqual({ uid: 'u1' });
  });

  it('reject missing or wrongly typed fields', () => {
    expect(codeOf(() => parseSetUserRole({ uid: '', role: 'admin' }))).toBe('invalid-argument');
    expect(codeOf(() => parseSetUserDisabled({ uid: 'u1', disabled: 'yes' }))).toBe('invalid-argument');
    expect(codeOf(() => parseDeleteUser({}))).toBe('invalid-argument');
  });
});

describe('assertActiveAdmin', () => {
  it('accepts an enabled admin', () => {
    expect(codeOf(() => assertActiveAdmin({ disabled: false, customClaims: { role: 'admin' } }))).toBeUndefined();
  });

  it.each([
    { disabled: false, customClaims: { role: 'viewer' } },
    { disabled: false, customClaims: undefined },
    { disabled: true, customClaims: { role: 'admin' } }
  ])('refuses %j', (caller) => {
    expect(codeOf(() => assertActiveAdmin(caller))).toBe('permission-denied');
  });
});

describe('assertNotSelf', () => {
  it('refuses changes to your own account', () => {
    expect(codeOf(() => assertNotSelf('u1', 'u1'))).toBe('failed-precondition');
    expect(codeOf(() => assertNotSelf('u1', 'u2'))).toBeUndefined();
  });
});

describe('toUserSummary', () => {
  const base: AuthUserLike = {
    uid: 'u1',
    email: 'family@gmail.com',
    displayName: 'Family',
    disabled: false,
    customClaims: { role: 'viewer' },
    metadata: { creationTime: 'Sun, 20 Dec 2026 10:00:00 GMT', lastSignInTime: 'Sun, 20 Dec 2026 12:30:00 GMT' }
  };

  it('maps an active user', () => {
    expect(toUserSummary(base)).toEqual({
      uid: 'u1',
      email: 'family@gmail.com',
      displayName: 'Family',
      role: 'viewer',
      status: 'active',
      createdAtIso: '2026-12-20T10:00:00.000Z',
      lastSignInAtIso: '2026-12-20T12:30:00.000Z'
    });
  });

  it('is invited until the first sign-in', () => {
    const summary = toUserSummary({ ...base, displayName: undefined, metadata: { creationTime: base.metadata.creationTime } });
    expect(summary).toMatchObject({ status: 'invited', lastSignInAtIso: null, displayName: null });
  });

  it('shows disabled over any other status', () => {
    expect(toUserSummary({ ...base, disabled: true }).status).toBe('disabled');
  });

  it('reports an unknown role as null', () => {
    expect(toUserSummary({ ...base, customClaims: { role: 'owner' } }).role).toBeNull();
  });
});
