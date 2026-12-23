import { describe, expect, it } from 'vitest';
import { describeVersion } from './version.js';

describe('describeVersion', () => {
  it('shows the commit and the build time', () => {
    expect(describeVersion({ VITE_APP_COMMIT: '1a2b3c4', VITE_APP_BUILT_AT: '2026-12-23T09:40:00.000Z', DEV: false }, 'UTC')).toBe(
      'Version 1a2b3c4 · built 23/12/2026, 09:40'
    );
  });

  it('marks a development server or a missing stamp', () => {
    expect(describeVersion({ VITE_APP_COMMIT: '1a2b3c4', VITE_APP_BUILT_AT: '2026-12-23T09:40:00.000Z', DEV: true })).toBe('Development build');
    expect(describeVersion({})).toBe('Development build');
  });
});
