import { useEffect, useState } from 'react';
import type { Role } from './auth/session.js';
import { hashFor, tabFromHash, type Tab } from './navigation.js';

/** Current tab, kept in step with the URL hash (back and forward buttons work). */
export function useTab(role: Role): [Tab, (tab: Tab) => void] {
  const [tab, setTab] = useState(() => tabFromHash(window.location.hash, role));

  useEffect(() => {
    const onHashChange = () => setTab(tabFromHash(window.location.hash, role));
    onHashChange();
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [role]);

  return [tab, (next) => (window.location.hash = hashFor(next))];
}
