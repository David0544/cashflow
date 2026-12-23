// Pure tab logic. The current tab lives in the URL hash (#/admin), so a refresh or a
// shared link keeps it.
import type { Role } from './auth/session.js';

/** Every tab the app has; each one maps to a screen in ui/Shell.tsx. */
export type Tab = 'home' | 'transactions' | 'admin' | 'system';

/** Text shown on each tab button. */
export const TAB_LABELS: Record<Tab, string> = {
  home: 'Home',
  transactions: 'Transactions',
  admin: 'Admin',
  system: 'System'
};

/** Tabs a role may open, in display order. Only admins see Admin and System. */
export function tabsFor(role: Role): Tab[] {
  return role === 'admin' ? ['home', 'transactions', 'admin', 'system'] : ['home', 'transactions'];
}

/** Reads the tab from a hash like "#/admin"; anything unknown or not allowed falls back to Home. */
export function tabFromHash(hash: string, role: Role): Tab {
  const name = hash.replace(/^#\/?/, '');
  return tabsFor(role).find((tab) => tab === name) ?? 'home';
}

/**
 * Tabs to keep mounted: every tab opened so far plus the current one, limited to what the
 * role may open. A tab is built on its first visit only and then kept (hidden) while
 * another tab shows, so its data is not fetched again on every switch.
 */
export function openedTabs(previous: readonly Tab[], current: Tab, role: Role): Tab[] {
  const allowed = tabsFor(role);
  return allowed.filter((tab) => tab === current || previous.includes(tab));
}

/** The URL hash for a tab, e.g. "#/admin"; the inverse of tabFromHash. */
export function hashFor(tab: Tab): string {
  return `#/${tab}`;
}
