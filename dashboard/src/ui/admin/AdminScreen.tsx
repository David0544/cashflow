import { useAccountNames } from '../../admin/useAccountNames.js';
import { useCredentials } from '../../admin/useCredentials.js';
import { useCommands } from '../../admin/useCommands.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { useUsers } from '../../admin/useUsers.js';
import { CredentialsSection } from './CredentialsSection.js';
import { CardsSection } from './CardsSection.js';
import { SystemSection } from './SystemSection.js';
import { UsersSection } from './UsersSection.js';

interface Props {
  currentUid: string;
}

/**
 * Admin tab (admins only): system status and history, account credentials, card names, then
 * users. The history, scrape progress and cards are live Firestore reads; users and credentials load on
 * the first visit, stay while other tabs show (see ui/Shell.tsx), and reload with Refresh
 * or after an action.
 */
export function AdminScreen({ currentUid }: Props) {
  const system = useSystemEvents();
  const credentials = useCredentials();
  const commands = useCommands();
  const users = useUsers();
  const cards = useAccountNames();
  const pending = credentials.pending || users.pending;

  return (
    <main className="page">
      <div className="section-header">
        <h1>Admin</h1>
        <button
          disabled={pending}
          onClick={() => {
            void credentials.refresh();
            void users.refresh();
          }}
        >
          {pending ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <SystemSection {...system} />
      <CredentialsSection {...credentials} events={system.events} commands={commands} />
      <CardsSection {...cards} />
      <UsersSection {...users} currentUid={currentUid} />
    </main>
  );
}
