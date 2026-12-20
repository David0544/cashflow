import { useSession } from '../auth/useSession.js';
import { HomeScreen } from './HomeScreen.js';
import { NoAccessScreen } from './NoAccessScreen.js';
import { SignInScreen } from './SignInScreen.js';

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
      return <HomeScreen user={session.user} onSignOut={signOut} />;
  }
}
