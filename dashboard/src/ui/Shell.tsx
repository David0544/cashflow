import { useEffect, useState } from 'react';
import type { SignedInUser } from '../auth/session.js';
import { openedTabs, TAB_LABELS, tabsFor, type Tab } from '../navigation.js';
import { useTab } from '../useTab.js';
import { appVersion } from '../version.js';
import { AdminScreen } from './admin/AdminScreen.js';
import { HomeScreen } from './home/HomeScreen.js';
import { TransactionsScreen } from './transactions/TransactionsScreen.js';

interface Props {
  user: SignedInUser;
  onSignOut: () => void;
}

/** Frame for a signed-in user: top bar with tabs, name and sign-out, the current tab's screen, and the build's version. */
export function Shell({ user, onSignOut }: Props) {
  const [tab, setTab] = useTab(user.role);
  // Tabs opened so far stay mounted (hidden when not shown), so they keep their data.
  const [opened, setOpened] = useState<Tab[]>([tab]);
  useEffect(() => setOpened((previous) => openedTabs(previous, tab, user.role)), [tab, user.role]);

  return (
    <>
      <header className="topbar">
        <strong>Cashflow</strong>
        <nav className="tabs">
          {tabsFor(user.role).map((name) => (
            <button key={name} className={name === tab ? 'tab active' : 'tab'} onClick={() => setTab(name)}>
              {TAB_LABELS[name]}
            </button>
          ))}
        </nav>
        <span className="spacer" />
        <span className="muted">
          {user.displayName} · {user.role}
        </span>
        <button onClick={onSignOut}>Sign out</button>
      </header>
      {opened.includes('home') && (
        <div hidden={tab !== 'home'}>
          <HomeScreen />
        </div>
      )}
      {opened.includes('transactions') && (
        <div hidden={tab !== 'transactions'}>
          <TransactionsScreen isAdmin={user.role === 'admin'} />
        </div>
      )}
      {opened.includes('admin') && (
        <div hidden={tab !== 'admin'}>
          <AdminScreen currentUid={user.uid} />
        </div>
      )}
      <footer className="version">{appVersion()}</footer>
    </>
  );
}
