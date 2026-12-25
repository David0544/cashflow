import { describe, expect, it } from 'vitest';
import type { UserSummary } from '../../../functions/src/users/api.js';
import { canManage, describeCallError, describeListenError } from './users-view.js';
import { he } from '../i18n/he.js';

describe('canManage', () => {
  const user = { uid: 'u2' } as UserSummary;

  it('allows other accounts but not your own', () => {
    expect(canManage(user, 'u1')).toBe(true);
    expect(canManage(user, 'u2')).toBe(false);
  });
});

describe('describeCallError', () => {
  it('passes through messages the functions raise on purpose', () => {
    expect(describeCallError({ code: 'functions/already-exists', message: 'a@b.com already has an account.' })).toBe(
      'a@b.com already has an account.'
    );
  });

  it('asks to sign in again when the session ended', () => {
    expect(describeCallError({ code: 'functions/unauthenticated', message: 'Sign in first.' })).toBe(
      'Your session has ended. Sign in again.'
    );
  });

  it('says when a call ran too long', () => {
    expect(describeCallError({ code: 'functions/deadline-exceeded', message: 'deadline-exceeded' })).toBe(
      'It took too long and was stopped. See the System tab, then try again.'
    );
  });

  it('hides unexpected errors behind a generic message', () => {
    expect(describeCallError({ code: 'functions/internal', message: 'INTERNAL' })).toBe(
      'Something went wrong. Please try again.'
    );
    expect(describeCallError(undefined)).toBe('Something went wrong. Please try again.');
  });
});

describe('describeListenError', () => {
  it('names what stopped and the code when there is one', () => {
    expect(describeListenError('systemHistory', { code: 'permission-denied' })).toBe(
      'Could not follow the system history (permission-denied). Reload the page.'
    );
    expect(describeListenError('scrapeProgress', new Error('x'))).toBe('Could not follow scrape progress. Reload the page.');
  });

  it('speaks Hebrew with the Hebrew messages', () => {
    expect(describeListenError('transactions', { code: 'permission-denied' }, he.errors)).toBe(
      'לא ניתן לטעון את התנועות (permission-denied). טענו מחדש את הדף.'
    );
    expect(describeCallError({ code: 'functions/internal' }, he.errors)).toBe('משהו השתבש. נסו שוב.');
  });
});
