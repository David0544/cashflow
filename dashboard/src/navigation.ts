// Pure tab logic. The current tab lives in the URL hash (#/admin), so a refresh or a
// shared link keeps it.
import type { Role } from './auth/session.js';

/** Every tab the app has; each one maps to a screen in ui/Shell.tsx. */
export type Tab = 'home' | 'admin';

/** Text shown on each tab button. */
export const TAB_LABELS: Record<Tab, string> = {
  home: 'Home',
  admin: 'Admin'
};

/** Tabs a role may open, in display order. Only admins see Admin. */
export function tabsFor(role: Role): Tab[] {
  return role === 'admin' ? ['home', 'admin'] : ['home'];
}

/** Reads the tab from a hash like "#/admin"; anything unknown or not allowed falls back to Home. */
export function tabFromHash(hash: string, role: Role): Tab {
  const name = hash.replace(/^#\/?/, '');
  return tabsFor(role).find((tab) => tab === name) ?? 'home';
}

/** The URL hash for a tab, e.g. "#/admin"; the inverse of tabFromHash. */
export function hashFor(tab: Tab): string {
  return `#/${tab}`;
}
