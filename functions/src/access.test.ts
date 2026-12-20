import { describe, expect, it } from 'vitest';
import { decideAccess, normalizeEmail, parseAllowedUser } from './access.js';

describe('normalizeEmail', () => {
  it('trims and lowercases', () => {
    expect(normalizeEmail(' Owner@Gmail.com ')).toBe('owner@gmail.com');
  });
});

describe('parseAllowedUser', () => {
  it('reads a known role', () => {
    expect(parseAllowedUser({ role: 'admin' })).toBe('admin');
    expect(parseAllowedUser({ role: 'viewer', addedBy: 'x' })).toBe('viewer');
  });

  it.each([undefined, null, {}, { role: 'Admin' }, { role: true }])('rejects %j', (data) => {
    expect(parseAllowedUser(data)).toBeUndefined();
  });
});

describe('decideAccess', () => {
  const verified = { email: 'family@gmail.com', emailVerified: true };

  it('allows a verified email that has a role', () => {
    expect(decideAccess(verified, 'viewer')).toEqual({ allowed: true, role: 'viewer' });
  });

  it('refuses an email without a stored role', () => {
    expect(decideAccess(verified, undefined)).toEqual({ allowed: false, reason: 'email not on the access list' });
  });

  it('refuses an unverified email even with a role', () => {
    expect(decideAccess({ ...verified, emailVerified: false }, 'admin')).toEqual({
      allowed: false,
      reason: 'email not verified'
    });
  });

  it('refuses an account without an email', () => {
    expect(decideAccess({ emailVerified: true }, 'admin')).toMatchObject({ allowed: false });
  });
});
