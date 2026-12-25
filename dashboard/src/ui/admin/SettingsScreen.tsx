import { useAccountNames } from '../../admin/useAccountNames.js';
import { useCredentials } from '../../admin/useCredentials.js';
import { useCommands } from '../../admin/useCommands.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { useUsers } from '../../admin/useUsers.js';
import { CredentialsSection } from './CredentialsSection.js';
import { CardsSection } from './CardsSection.js';
import { UsersSection } from './UsersSection.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  currentUid: string;
}

/**
 * Settings tab (admins only): account credentials, card names, then users. Scrape progress,
 * last scrapes (from the system history; the history itself has its own System tab) and
 * cards are live Firestore reads; users and credentials load on the first visit, stay
 * while other tabs show (see ui/Shell.tsx), and reload with Refresh or after an action.
 */
export function SettingsScreen({ currentUid }: Props) {
  const t = useT();
  const system = useSystemEvents();
  const credentials = useCredentials();
  const commands = useCommands();
  const users = useUsers();
  const cards = useAccountNames();
  const pending = credentials.pending || users.pending;

  return (
    <main className="page">
      <div className="section-header">
        <h1>{t.settings.title}</h1>
        <button
          disabled={pending}
          onClick={() => {
            void credentials.refresh();
            void users.refresh();
          }}
        >
          {pending ? t.common.loading : t.settings.refresh}
        </button>
      </div>
      <CredentialsSection {...credentials} events={system.events} commands={commands} />
      <CardsSection {...cards} />
      <UsersSection {...users} currentUid={currentUid} />
    </main>
  );
}
