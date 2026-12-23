import type { Role, UserSummary } from '../../../../functions/src/users/api.js';
import { AddUserForm } from './AddUserForm.js';
import { UserRow } from './UserRow.js';

interface Props {
  currentUid: string;
  users?: UserSummary[];
  error?: string;
  pending: boolean;
  add: (email: string, role: Role) => Promise<boolean>;
  setRole: (uid: string, role: Role) => void;
  setDisabled: (uid: string, disabled: boolean) => void;
  remove: (uid: string) => void;
}

/**
 * Settings tab's Users section: the user table and the add-user form. `currentUid` marks your
 * own row. Data and actions come from SettingsScreen.
 */
export function UsersSection({ currentUid, users, error, pending, add, setRole, setDisabled, remove }: Props) {

  return (
    <section>
      <h2>Users</h2>
      <p className="muted">
        Only these accounts can sign in. A new user is <em>invited</em> until their first Google sign-in.
      </p>
      {error && <p className="error">{error}</p>}
      {users === undefined ? (
        <p className="muted">{pending ? 'Loading…' : ''}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((user) => (
                <UserRow
                  key={user.uid}
                  user={user}
                  currentUid={currentUid}
                  pending={pending}
                  onRoleChange={(role) => setRole(user.uid, role)}
                  onDisabledChange={(disabled) => setDisabled(user.uid, disabled)}
                  onDelete={() => remove(user.uid)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AddUserForm pending={pending} onAdd={add} />
    </section>
  );
}
