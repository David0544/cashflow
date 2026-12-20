interface Props {
  error?: string;
  onSignIn: () => void;
}

/** Shown when signed out: the Google sign-in button and the last sign-in error, if any. */
export function SignInScreen({ error, onSignIn }: Props) {
  return (
    <main className="centered">
      <h1>Cashflow</h1>
      <button onClick={onSignIn}>Sign in with Google</button>
      {error && <p className="error">{error}</p>}
    </main>
  );
}
