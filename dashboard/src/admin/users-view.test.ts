import { describe, expect, it } from 'vitest';
import type { UserSummary } from '../../../functions/src/users/api.js';
import { canManage, describeCallError, formatDateTime } from './users-view.js';

describe('formatDateTime', () => {
  it('formats a date and time', () => {
    expect(formatDateTime('2026-12-20T12:02:00.000Z', 'UTC')).toBe('20/12/2026, 12:02');
  });

  it('shows a dash when there is no date', () => {
    expect(formatDateTime(null)).toBe('—');
  });
});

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

  it('hides unexpected errors behind a generic message', () => {
    expect(describeCallError({ code: 'functions/internal', message: 'INTERNAL' })).toBe(
      'Something went wrong. Please try again.'
    );
    expect(describeCallError(undefined)).toBe('Something went wrong. Please try again.');
  });
});
