import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { useUsers } from '../../admin/useUsers.js';
import { SystemSection } from './SystemSection.js';
import { UsersSection } from './UsersSection.js';

interface Props {
  currentUid: string;
}

/**
 * Admin tab (admins only): system status and history first, then user management. Data
 * loads on the first visit and is kept while other tabs show (see ui/Shell.tsx); the
 * Refresh button reloads both sections. User actions reload the user list on their own.
 */
export function AdminScreen({ currentUid }: Props) {
  const system = useSystemEvents();
  const users = useUsers();
  const pending = system.pending || users.pending;

  return (
    <main className="page">
      <div className="section-header">
        <h1>Admin</h1>
        <button
          disabled={pending}
          onClick={() => {
            void system.refresh();
            void users.refresh();
          }}
        >
          {pending ? 'Loading…' : 'Refresh'}
        </button>
      </div>
      <SystemSection {...system} />
      <UsersSection {...users} currentUid={currentUid} />
    </main>
  );
}
