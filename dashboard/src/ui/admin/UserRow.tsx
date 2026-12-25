import { ROLES, type Role, type UserSummary } from '../../../../functions/src/users/api.js';
import { canManage } from '../../admin/users-view.js';
import { DateTime } from '../DateTime.js';
import { useT } from '../../i18n/LanguageProvider.js';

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
  const t = useT();
  const m = t.settings;
  const manageable = canManage(user, currentUid);
  const disabled = user.status === 'disabled';

  return (
    <tr>
      <td>
        {user.email}
        {!manageable && <span className="muted">{m.you}</span>}
      </td>
      <td>
        <select
          value={user.role ?? ''}
          disabled={!manageable || pending}
          onChange={(event) => onRoleChange(event.target.value as Role)}
        >
          {user.role === null && <option value="">{m.noRole}</option>}
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {t.userMenu.roles[role]}
            </option>
          ))}
        </select>
      </td>
      <td>
        <span className={`badge ${user.status}`}>{m.statuses[user.status]}</span>
      </td>
      <td>
        <DateTime iso={user.lastSignInAtIso} />
      </td>
      <td className="actions">
        {manageable && (
          <>
            <button disabled={pending} onClick={() => onDisabledChange(!disabled)}>
              {disabled ? m.enable : m.disable}
            </button>
            <button
              className="danger"
              disabled={pending}
              onClick={() => window.confirm(m.deleteConfirm(user.email)) && onDelete()}
            >
              {m.delete}
            </button>
          </>
        )}
      </td>
    </tr>
  );
}
