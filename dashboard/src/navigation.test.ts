import { describe, expect, it } from 'vitest';
import { hashFor, tabFromHash, tabsFor } from './navigation.js';

describe('tabsFor', () => {
  it('shows Admin to admins only', () => {
    expect(tabsFor('admin')).toEqual(['home', 'admin']);
    expect(tabsFor('viewer')).toEqual(['home']);
  });
});

describe('tabFromHash', () => {
  it('reads an allowed tab', () => {
    expect(tabFromHash('#/admin', 'admin')).toBe('admin');
    expect(tabFromHash('#admin', 'admin')).toBe('admin');
  });

  it('falls back to Home for unknown or forbidden tabs', () => {
    expect(tabFromHash('', 'admin')).toBe('home');
    expect(tabFromHash('#/nope', 'admin')).toBe('home');
    expect(tabFromHash('#/admin', 'viewer')).toBe('home');
  });

  it('round-trips with hashFor', () => {
    expect(tabFromHash(hashFor('admin'), 'admin')).toBe('admin');
  });
});
