import { ROLES, type Role, type UserSummary } from '../../../../functions/src/users/api.js';
import { canManage, STATUS_LABELS } from '../../admin/users-view.js';
import { formatDateTime } from '../../format.js';

interface Props {
  user: UserSummary;
  currentUid: string;
  pending: boolean;
  onRoleChange: (role: Role) => void;
  onDisabledChange: (disabled: boolean) => void;
  onDelete: () => void;
}

/**
 * One row of the user table: email, role dropdown, status badge, last sign-in, and
 * Disable/Enable and Delete buttons. Your own row shows no controls.
 */
export function UserRow({ user, currentUid, pending, onRoleChange, onDisabledChange, onDelete }: Props) {
  const manageable = canManage(user, currentUid);
  const disabled = user.status === 'disabled';

  return (
    <tr>
      <td>
        {user.email}
        {!manageable && <span className="muted"> (you)</span>}
      </td>
      <td>
        <select
          value={user.role ?? ''}
          disabled={!manageable || pending}
          onChange={(event) => onRoleChange(event.target.value as Role)}
        >
          {user.role === null && <option value="">no role</option>}
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>
      </td>
      <td>
        <span className={`badge ${user.status}`}>{STATUS_LABELS[user.status]}</span>
      </td>
      <td>{formatDateTime(user.lastSignInAtIso)}</td>
      <td className="actions">
        {manageable && (
          <>
            <button disabled={pending} onClick={() => onDisabledChange(!disabled)}>
              {disabled ? 'Enable' : 'Disable'}
            </button>
            <button
              className="danger"
              disabled={pending}
              onClick={() => window.confirm(`Delete ${user.email}? They will no longer be able to sign in.`) && onDelete()}
            >
              Delete
            </button>
          </>
        )}
      </td>
    </tr>
  );
}
