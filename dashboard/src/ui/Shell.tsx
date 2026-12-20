import type { SignedInUser } from '../auth/session.js';
import { TAB_LABELS, tabsFor } from '../navigation.js';
import { useTab } from '../useTab.js';
import { AdminScreen } from './admin/AdminScreen.js';
import { HomeScreen } from './HomeScreen.js';

interface Props {
  user: SignedInUser;
  onSignOut: () => void;
}

/** Frame for a signed-in user: top bar with tabs, name and sign-out, and the current tab's screen. */
export function Shell({ user, onSignOut }: Props) {
  const [tab, setTab] = useTab(user.role);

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
      {tab === 'admin' ? <AdminScreen currentUid={user.uid} /> : <HomeScreen user={user} />}
    </>
  );
}
