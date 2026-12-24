import { useT } from '../i18n/LanguageProvider.js';

interface Props {
  email: string;
  onSignOut: () => void;
}

/** Shown to a signed-in account without a role: it can only sign out. */
export function NoAccessScreen({ email, onSignOut }: Props) {
  const t = useT();
  return (
    <main className="centered">
      <h1>{t.noAccess.title}</h1>
      <p>{t.noAccess.notAuthorized(email)}</p>
      <button onClick={onSignOut}>{t.common.signOut}</button>
    </main>
  );
}
