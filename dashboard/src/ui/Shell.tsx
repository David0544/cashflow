import { useEffect, useState } from 'react';
import type { SignedInUser } from '../auth/session.js';
import { openedTabs, TAB_LABELS, tabsFor, type Tab } from '../navigation.js';
import { useTab } from '../useTab.js';
import { appVersion } from '../version.js';
import { SettingsScreen } from './admin/SettingsScreen.js';
import { HomeScreen } from './home/HomeScreen.js';
import { CategoriesProvider } from '../transactions/CategoriesProvider.js';
import { CategorizationScreen } from './categorization/CategorizationScreen.js';
import { SystemScreen } from './system/SystemScreen.js';
import { TransactionsScreen } from './transactions/TransactionsScreen.js';

interface Props {
  user: SignedInUser;
  onSignOut: () => void;
}

/** Frame for a signed-in user: top bar with the app name and build version, tabs, name and sign-out, and the current tab's screen. */
export function Shell({ user, onSignOut }: Props) {
  const [tab, setTab] = useTab(user.role);
  // Tabs opened so far stay mounted (hidden when not shown), so they keep their data.
  const [opened, setOpened] = useState<Tab[]>([tab]);
  useEffect(() => setOpened((previous) => openedTabs(previous, tab, user.role)), [tab, user.role]);

  return (
    // One categories list for every tab (ADR-016).
    <CategoriesProvider>
      <header className="topbar">
        <div className="brand">
          <strong>Cashflow</strong>
          <span className="version" title="Dashboard version: commit · build time">
            {appVersion()}
          </span>
        </div>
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
      {opened.includes('categorization') && (
        <div hidden={tab !== 'categorization'}>
          <CategorizationScreen />
        </div>
      )}
      {opened.includes('settings') && (
        <div hidden={tab !== 'settings'}>
          <SettingsScreen currentUid={user.uid} />
        </div>
      )}
      {opened.includes('system') && (
        <div hidden={tab !== 'system'}>
          <SystemScreen />
        </div>
      )}
    </CategoriesProvider>
  );
}
