import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDuration } from './format.js';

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
