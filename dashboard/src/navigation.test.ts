import { describe, expect, it } from 'vitest';
import { hashFor, openedTabs, tabFromHash, tabsFor } from './navigation.js';

describe('tabsFor', () => {
  it('shows Rules, Settings and System to admins only', () => {
    expect(tabsFor('admin')).toEqual(['home', 'transactions', 'categorization', 'settings', 'system']);
    expect(tabsFor('viewer')).toEqual(['home', 'transactions']);
  });
});

describe('tabFromHash', () => {
  it('reads an allowed tab', () => {
    expect(tabFromHash('#/settings', 'admin')).toBe('settings');
    expect(tabFromHash('#settings', 'admin')).toBe('settings');
  });

  it('opens a renamed tab from an old link', () => {
    expect(tabFromHash('#/admin', 'admin')).toBe('settings');
    expect(tabFromHash('#/rules', 'admin')).toBe('categorization');
  });

  it('falls back to Home for unknown or forbidden tabs', () => {
    expect(tabFromHash('', 'admin')).toBe('home');
    expect(tabFromHash('#/nope', 'admin')).toBe('home');
    expect(tabFromHash('#/settings', 'viewer')).toBe('home');
    expect(tabFromHash('#/admin', 'viewer')).toBe('home');
    expect(tabFromHash('#/system', 'viewer')).toBe('home');
    expect(tabFromHash('#/categorization', 'viewer')).toBe('home');
  });

  it('round-trips with hashFor', () => {
    expect(tabFromHash(hashFor('settings'), 'admin')).toBe('settings');
  });
});

describe('openedTabs', () => {
  it('adds the current tab and keeps earlier ones, in display order', () => {
    expect(openedTabs([], 'home', 'admin')).toEqual(['home']);
    expect(openedTabs(['home'], 'settings', 'admin')).toEqual(['home', 'settings']);
    expect(openedTabs(['settings', 'home'], 'home', 'admin')).toEqual(['home', 'settings']);
  });

  it('drops tabs the role may no longer open', () => {
    expect(openedTabs(['home', 'transactions', 'categorization', 'settings', 'system'], 'home', 'viewer')).toEqual(['home', 'transactions']);
  });
});
