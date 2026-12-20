interface Props {
  email: string;
  onSignOut: () => void;
}

/** Shown to a signed-in account without a role: it can only sign out. */
export function NoAccessScreen({ email, onSignOut }: Props) {
  return (
    <main className="centered">
      <h1>No access</h1>
      <p>{email} is not authorized to use Cashflow.</p>
      <button onClick={onSignOut}>Sign out</button>
    </main>
  );
}
