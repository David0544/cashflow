import { useSession } from '../auth/useSession.js';
import { NoAccessScreen } from './NoAccessScreen.js';
import { Shell } from './Shell.js';
import { SignInScreen } from './SignInScreen.js';

/** Top-level screen switch: shows the screen that matches the session status. */
export function App() {
  const { session, signInError, signIn, signOut } = useSession();

  switch (session.status) {
    case 'loading':
      return <main className="centered">Loading…</main>;
    case 'signedOut':
      return <SignInScreen error={signInError} onSignIn={signIn} />;
    case 'noAccess':
      return <NoAccessScreen email={session.email} onSignOut={signOut} />;
    case 'signedIn':
      return <Shell user={session.user} onSignOut={signOut} />;
  }
}
