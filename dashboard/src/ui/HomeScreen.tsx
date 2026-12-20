import { canEdit, type SignedInUser } from '../auth/session.js';

interface Props {
  user: SignedInUser;
}

/** Home tab: a greeting for now; the Overview content comes later. */
export function HomeScreen({ user }: Props) {
  return (
    <main className="centered">
      <h1>Hello, {user.displayName}</h1>
      <p className="muted">{canEdit(user) ? 'You can view and approve changes.' : 'You have view-only access.'}</p>
    </main>
  );
}
