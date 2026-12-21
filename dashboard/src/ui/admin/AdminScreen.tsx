import { useAccountNames } from '../../admin/useAccountNames.js';
import { useBankAccounts } from '../../admin/useBankAccounts.js';
import { useCommands } from '../../admin/useCommands.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { useUsers } from '../../admin/useUsers.js';
import { BankAccountsSection } from './BankAccountsSection.js';
import { CardsSection } from './CardsSection.js';
import { SystemSection } from './SystemSection.js';
import { UsersSection } from './UsersSection.js';

interface Props {
  currentUid: string;
}

/**
 * Admin tab (admins only): system status and history, bank accounts, card names, then
 * users. The history, scrape progress and cards are live Firestore reads; users and bank accounts load on
 * the first visit, stay while other tabs show (see ui/Shell.tsx), and reload with Refresh
 * or after an action.
 */
export function AdminScreen({ currentUid }: Props) {
  const system = useSystemEvents();
  const bankAccounts = useBankAccounts();
  const commands = useCommands();
  const users = useUsers();
  const cards = useAccountNames();
  const pending = bankAccounts.pending || users.pending;

  return (
    <main className="page">
      <div className="section-header">
        <h1>Admin</h1>
        <button
          disabled={pending}
          onClick={() => {
            void bankAccounts.refresh();
            void users.refresh();
          }}
        >
          {pending ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <SystemSection {...system} />
      <BankAccountsSection {...bankAccounts} events={system.events} commands={commands} />
      <CardsSection {...cards} />
      <UsersSection {...users} currentUid={currentUid} />
    </main>
  );
}
