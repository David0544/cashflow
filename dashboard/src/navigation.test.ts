import { describe, expect, it } from 'vitest';
import { hashFor, openedTabs, tabFromHash, tabsFor } from './navigation.js';

describe('tabsFor', () => {
  it('shows Admin and System to admins only', () => {
    expect(tabsFor('admin')).toEqual(['home', 'transactions', 'admin', 'system']);
    expect(tabsFor('viewer')).toEqual(['home', 'transactions']);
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
    expect(tabFromHash('#/system', 'viewer')).toBe('home');
  });

  it('round-trips with hashFor', () => {
    expect(tabFromHash(hashFor('admin'), 'admin')).toBe('admin');
  });
});

describe('openedTabs', () => {
  it('adds the current tab and keeps earlier ones, in display order', () => {
    expect(openedTabs([], 'home', 'admin')).toEqual(['home']);
    expect(openedTabs(['home'], 'admin', 'admin')).toEqual(['home', 'admin']);
    expect(openedTabs(['admin', 'home'], 'home', 'admin')).toEqual(['home', 'admin']);
  });

  it('drops tabs the role may no longer open', () => {
    expect(openedTabs(['home', 'transactions', 'admin', 'system'], 'home', 'viewer')).toEqual(['home', 'transactions']);
  });
});
