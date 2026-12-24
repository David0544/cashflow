import { useEffect, useState } from 'react';
import type { SignedInUser } from '../auth/session.js';
import { useT } from '../i18n/LanguageProvider.js';
import { openedTabs, tabsFor, type Tab } from '../navigation.js';
import { useTab } from '../useTab.js';
import { appVersion } from '../version.js';
import { SettingsScreen } from './admin/SettingsScreen.js';
import { HomeScreen } from './home/HomeScreen.js';
import { CategoriesProvider } from '../transactions/CategoriesProvider.js';
import { CategorizationScreen } from './categorization/CategorizationScreen.js';
import { SystemScreen } from './system/SystemScreen.js';
import { TransactionsScreen } from './transactions/TransactionsScreen.js';
import { TabIcon } from './TabIcon.js';
import { UserMenu } from './UserMenu.js';

interface Props {
  user: SignedInUser;
  onSignOut: () => void;
}

/** Frame for a signed-in user: top bar with the app name and build version, tabs and the user menu, and the current tab's screen. */
export function Shell({ user, onSignOut }: Props) {
  const t = useT();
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
          <span className="version" title={t.shell.versionTitle}>
            {appVersion()}
          </span>
        </div>
        <nav className="tabs">
          {tabsFor(user.role).map((name) => (
            <button
              key={name}
              className={name === tab ? 'tab active' : 'tab'}
              aria-current={name === tab ? 'page' : undefined}
              onClick={() => setTab(name)}
            >
              <TabIcon tab={name} />
              <span className="tab-label">{t.tabs[name]}</span>
            </button>
          ))}
        </nav>
        <UserMenu user={user} onSignOut={onSignOut} />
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
