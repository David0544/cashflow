import { SystemSection } from './SystemSection.js';
import { UsersSection } from './UsersSection.js';

interface Props {
  currentUid: string;
}

/** Admin tab (admins only): system status and history first, then user management. */
export function AdminScreen({ currentUid }: Props) {
  return (
    <main className="page">
      <SystemSection />
      <UsersSection currentUid={currentUid} />
    </main>
  );
}
