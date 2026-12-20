import { describe, expect, it } from 'vitest';
import { decideSignIn, isRole } from './access.js';

describe('isRole', () => {
  it('accepts only the exact role names', () => {
    expect(isRole('admin')).toBe(true);
    expect(isRole('viewer')).toBe(true);
    expect(isRole('Admin')).toBe(false);
    expect(isRole(undefined)).toBe(false);
  });
});

describe('decideSignIn', () => {
  it('allows a verified account with a role claim', () => {
    expect(decideSignIn({ emailVerified: true, customClaims: { role: 'viewer' } })).toEqual({
      allowed: true,
      role: 'viewer'
    });
  });

  it.each([undefined, {}, { role: 'owner' }, { role: true }])('refuses claims %j', (customClaims) => {
    expect(decideSignIn({ emailVerified: true, customClaims })).toEqual({
      allowed: false,
      reason: 'account has no role'
    });
  });

  it('refuses an unverified email even with a role', () => {
    expect(decideSignIn({ emailVerified: false, customClaims: { role: 'admin' } })).toEqual({
      allowed: false,
      reason: 'email not verified'
    });
  });
});
