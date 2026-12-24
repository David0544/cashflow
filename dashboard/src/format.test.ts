import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDuration, linkParts } from './format.js';

describe('linkParts', () => {
  it('splits out web addresses, leaving the punctuation after them as text', () => {
    expect(linkParts('Failed to navigate to url https://bank.example/Login, status code: 403".')).toEqual([
      { text: 'Failed to navigate to url ' },
      { text: 'https://bank.example/Login', url: true },
      { text: ', status code: 403".' }
    ]);
  });

  it('keeps text without an address whole, and an address alone as a link', () => {
    expect(linkParts('invalid password')).toEqual([{ text: 'invalid password' }]);
    expect(linkParts('http://a.example/x?y=1')).toEqual([{ text: 'http://a.example/x?y=1', url: true }]);
    expect(linkParts('')).toEqual([]);
  });
});

describe('formatDateTime', () => {
  it('formats a date and time', () => {
    expect(formatDateTime('2026-12-20T12:02:00.000Z', 'UTC')).toBe('20/12/2026, 12:02');
  });

  it('shows a dash when there is no date', () => {
    expect(formatDateTime(null)).toBe('—');
  });
});

describe('formatDuration', () => {
  it('shows minutes and seconds, or seconds alone', () => {
    expect(formatDuration(134_000)).toBe('2m 14s');
    expect(formatDuration(45_400)).toBe('45s');
  });

  it('shows a dash when unknown', () => {
    expect(formatDuration(null)).toBe('—');
  });
});
