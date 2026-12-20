interface Props {
  email: string;
  onSignOut: () => void;
}

export function NoAccessScreen({ email, onSignOut }: Props) {
  return (
    <main className="centered">
      <h1>No access</h1>
      <p>{email} is not authorized to use Cashflow.</p>
      <button onClick={onSignOut}>Sign out</button>
    </main>
  );
}
