import { useState, type FormEvent } from 'react';
import { ROLES, type Role } from '../../../../functions/src/users/api.js';

interface Props {
  pending: boolean;
  onAdd: (email: string, role: Role) => Promise<boolean>;
}

/** Email and role inputs with an Add button; clears the email after a successful add. */
export function AddUserForm({ pending, onAdd }: Props) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('viewer');

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onAdd(email, role)) {
      setEmail('');
    }
  }

  return (
    <form className="add-user" onSubmit={submit}>
      <input
        type="email"
        placeholder="email@gmail.com"
        value={email}
        required
        onChange={(event) => setEmail(event.target.value)}
      />
      <select value={role} onChange={(event) => setRole(event.target.value as Role)}>
        {ROLES.map((name) => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </select>
      <button type="submit" disabled={pending}>
        Add user
      </button>
    </form>
  );
}
