import { useSession } from '../auth/useSession.js';
import { LanguageProvider, useT } from '../i18n/LanguageProvider.js';
import { NoAccessScreen } from './NoAccessScreen.js';
import { Shell } from './Shell.js';
import { SignInScreen } from './SignInScreen.js';

/** Top-level screen switch: shows the screen that matches the session status, in the user's language. */
export function App() {
  const { session, signInError, signIn, signOut } = useSession();
  return (
    <LanguageProvider uid={session.status === 'signedIn' ? session.user.uid : undefined}>
      <Screen session={session} signInError={signInError} signIn={signIn} signOut={signOut} />
    </LanguageProvider>
  );
}

function Screen({ session, signInError, signIn, signOut }: ReturnType<typeof useSession>) {
  const t = useT();
  switch (session.status) {
    case 'loading':
      return <main className="centered">{t.common.loading}</main>;
    case 'signedOut':
      return <SignInScreen error={signInError} onSignIn={signIn} />;
    case 'noAccess':
      return <NoAccessScreen email={session.email} onSignOut={signOut} />;
    case 'signedIn':
      return <Shell user={session.user} onSignOut={signOut} />;
  }
}
