import { canEdit, type SignedInUser } from '../auth/session.js';

interface Props {
  user: SignedInUser;
  onSignOut: () => void;
}

export function HomeScreen({ user, onSignOut }: Props) {
  return (
    <>
      <header className="topbar">
        <strong>Cashflow</strong>
        <span className="spacer" />
        <span className="muted">
          {user.displayName} · {user.role}
        </span>
        <button onClick={onSignOut}>Sign out</button>
      </header>
      <main className="centered">
        <h1>Hello, {user.displayName}</h1>
        <p className="muted">{canEdit(user) ? 'You can view and approve changes.' : 'You have view-only access.'}</p>
      </main>
    </>
  );
}
