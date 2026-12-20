import { useState, type FormEvent } from 'react';
import { companyById, COMPANY_OPTIONS } from '../../admin/bank-accounts-view.js';
import { LoginFieldInputs } from './LoginFieldInputs.js';

interface Props {
  pending: boolean;
  onAdd: (id: string, companyId: string, credentials: Record<string, string>) => Promise<boolean>;
}

/**
 * Name, bank and that bank's login fields. Typed values are cleared after a successful
 * add, or when switching bank, so a password does not stay in the page longer than needed.
 */
export function AddBankAccountForm({ pending, onAdd }: Props) {
  const [id, setId] = useState('');
  const [companyId, setCompanyId] = useState('');
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const company = companyById(companyId);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onAdd(id, companyId, credentials)) {
      setId('');
      setCompanyId('');
      setCredentials({});
    }
  }

  return (
    <form className="add-user" onSubmit={submit} autoComplete="off">
      <input
        placeholder="Name, e.g. max_family"
        value={id}
        required
        pattern="[a-z0-9_]{2,40}"
        title="2–40 characters: lowercase letters, digits and _"
        onChange={(event) => setId(event.target.value)}
      />
      <select
        value={companyId}
        required
        onChange={(event) => {
          setCompanyId(event.target.value);
          setCredentials({});
        }}
      >
        <option value="">Bank or card…</option>
        {COMPANY_OPTIONS.map((option) => (
          <option key={option.id} value={option.id}>
            {option.name}
          </option>
        ))}
      </select>
      {company && <LoginFieldInputs company={company} values={credentials} onChange={setCredentials} />}
      <button type="submit" disabled={pending}>
        Add account
      </button>
    </form>
  );
}
