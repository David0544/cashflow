import { useT } from '../i18n/LanguageProvider.js';

interface Props {
  error?: string;
  onSignIn: () => void;
}

/** Shown when signed out: the Google sign-in button and the last sign-in error, if any. */
export function SignInScreen({ error, onSignIn }: Props) {
  const t = useT();
  return (
    <main className="centered">
      <h1>Cashflow</h1>
      <button onClick={onSignIn}>{t.signIn.signInWithGoogle}</button>
      {error && <p className="error">{error}</p>}
    </main>
  );
}
