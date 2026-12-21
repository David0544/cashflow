import { useBankAccounts } from '../../admin/useBankAccounts.js';
import { useCommands } from '../../admin/useCommands.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { useUsers } from '../../admin/useUsers.js';
import { BankAccountsSection } from './BankAccountsSection.js';
import { SystemSection } from './SystemSection.js';
import { UsersSection } from './UsersSection.js';

interface Props {
  currentUid: string;
}

/**
 * Admin tab (admins only): system status and history, bank accounts, then users. Data
 * loads on the first visit and is kept while other tabs show (see ui/Shell.tsx); the
 * Refresh button reloads every section. Actions reload their own section's list.
 */
export function AdminScreen({ currentUid }: Props) {
  const system = useSystemEvents();
  const bankAccounts = useBankAccounts();
  // A finished scrape adds a history event and changes accounts' last scrape: reload history.
  const commands = useCommands(() => void system.refresh());
  const users = useUsers();
  const pending = system.pending || bankAccounts.pending || users.pending;

  return (
    <main className="page">
      <div className="section-header">
        <h1>Admin</h1>
        <button
          disabled={pending}
          onClick={() => {
            void system.refresh();
            void bankAccounts.refresh();
            void users.refresh();
          }}
        >
          {pending ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <SystemSection {...system} />
      <BankAccountsSection {...bankAccounts} events={system.events} commands={commands} />
      <UsersSection {...users} currentUid={currentUid} />
    </main>
  );
}
