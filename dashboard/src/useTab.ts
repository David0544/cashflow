import { useEffect, useState } from 'react';
import type { Role } from './auth/session.js';
import { hashFor, tabFromHash, type Tab } from './navigation.js';

// React side of navigation.ts: connects the pure tab rules to the browser's URL.

/**
 * Current tab, kept in step with the URL hash, so back and forward buttons, a refresh
 * and a bookmarked link all land on the right tab. Returns the tab and a function to
 * switch tabs.
 */
export function useTab(role: Role): [Tab, (tab: Tab) => void] {
  // Start from the hash in the address bar, e.g. "#/settings" when the page is reloaded.
  const [tab, setTab] = useState(() => tabFromHash(window.location.hash, role));

  useEffect(() => {
    // Any hash change (a tab click, the back button, a typed URL) re-reads the tab. It also
    // runs once now, so a role change (e.g. admin demoted to viewer) leaves a forbidden tab.
    const onHashChange = () => setTab(tabFromHash(window.location.hash, role));
    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [role]);

  // Switching only writes the hash; the listener above then updates the state, so the
  // URL stays the single source of truth.
  return [tab, (next) => (window.location.hash = hashFor(next))];
}
