import { describe, expect, it } from 'vitest';
import { assertActiveAdmin, RequestError } from './admin-access.js';

function codeOf(action: () => unknown): string | undefined {
  try {
    action();
  } catch (error) {
    return error instanceof RequestError ? error.code : 'not a RequestError';
  }
  return undefined;
}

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
