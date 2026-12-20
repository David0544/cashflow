import { describe, expect, it } from 'vitest';
import { decideAccess, parseAccessList } from './access.js';

describe('parseAccessList', () => {
  it('reads emails and roles, normalizing the emails', () => {
    const { list, invalidEntries } = parseAccessList({
      users: { ' Owner@Gmail.com ': 'admin', 'family@gmail.com': 'viewer' }
    });

    expect([...list]).toEqual([
      ['owner@gmail.com', 'admin'],
      ['family@gmail.com', 'viewer']
    ]);
    expect(invalidEntries).toEqual([]);
  });

  it('drops entries with an unknown role and reports them', () => {
    const { list, invalidEntries } = parseAccessList({
      users: { 'a@gmail.com': 'Admin', 'b@gmail.com': true, 'c@gmail.com': 'viewer' }
    });

    expect([...list.keys()]).toEqual(['c@gmail.com']);
    expect(invalidEntries).toEqual(['a@gmail.com', 'b@gmail.com']);
  });

  it.each([undefined, null, {}, { users: 'x' }, { users: null }])(
    'returns an empty list for a missing or malformed document (%j)',
    (data) => {
      expect(parseAccessList(data).list.size).toBe(0);
    }
  );
});

describe('decideAccess', () => {
  const { list } = parseAccessList({ users: { 'owner@gmail.com': 'admin', 'family@gmail.com': 'viewer' } });

  it('allows a listed, verified email with its role', () => {
    expect(decideAccess(list, { email: 'Family@Gmail.com', emailVerified: true })).toEqual({
      allowed: true,
      role: 'viewer'
    });
  });

  it('refuses an email that is not listed', () => {
    expect(decideAccess(list, { email: 'stranger@gmail.com', emailVerified: true })).toMatchObject({
      allowed: false
    });
  });

  it('refuses a listed email that is not verified', () => {
    expect(decideAccess(list, { email: 'owner@gmail.com', emailVerified: false })).toEqual({
      allowed: false,
      reason: 'email not verified'
    });
  });

  it('refuses an account without an email', () => {
    expect(decideAccess(list, { emailVerified: true })).toMatchObject({ allowed: false });
  });

  it('refuses everyone when the list is empty', () => {
    expect(decideAccess(new Map(), { email: 'owner@gmail.com', emailVerified: true })).toMatchObject({
      allowed: false
    });
  });
});
