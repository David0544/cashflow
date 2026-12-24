import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { assertHasRole, parseSetLanguage } from './logic.js';

describe('parseSetLanguage', () => {
  it('takes a known language', () => {
    expect(parseSetLanguage({ language: 'he' })).toBe('he');
    expect(parseSetLanguage({ language: 'en' })).toBe('en');
  });

  it.each([['an unknown one', { language: 'fr' }], ['none', {}], ['nothing', undefined]])('refuses %s', (_case, data) => {
    expect(() => parseSetLanguage(data)).toThrow(RequestError);
  });
});

describe('assertHasRole', () => {
  it('lets admins and viewers through and refuses the rest', () => {
    expect(() => assertHasRole({ role: 'admin' })).not.toThrow();
    expect(() => assertHasRole({ role: 'viewer' })).not.toThrow();
    expect(() => assertHasRole({ role: 'owner' })).toThrow(RequestError);
    expect(() => assertHasRole(undefined)).toThrow(RequestError);
  });
});
