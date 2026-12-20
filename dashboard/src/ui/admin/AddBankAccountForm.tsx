import { useState, type FormEvent } from 'react';
import {
  companyById,
  COMPANY_OPTIONS,
  suggestAccountName,
  toAccountName
} from '../../admin/bank-accounts-view.js';
import { LoginFieldInputs } from './LoginFieldInputs.js';

interface Props {
  /** Names already in use, so the suggested name does not collide. */
  existingIds: readonly string[];
  pending: boolean;
  onAdd: (id: string, companyId: string, credentials: Record<string, string>) => Promise<boolean>;
}

/**
 * Bank, name and that bank's login fields. Choosing a bank suggests a name unless one was
 * typed; the name is converted to the allowed form as it is typed. Typed values are cleared
 * after a successful add, or when switching bank, so a password does not linger in the page.
 */
export function AddBankAccountForm({ existingIds, pending, onAdd }: Props) {
  const [companyId, setCompanyId] = useState('');
  const [id, setId] = useState('');
  // A name the user typed is kept when they switch bank; a suggested one is replaced.
  const [nameTyped, setNameTyped] = useState(false);
  const [credentials, setCredentials] = useState<Record<string, string>>({});
  const company = companyById(companyId);

  function chooseCompany(next: string) {
    setCompanyId(next);
    setCredentials({});
    if (!nameTyped) {
      setId(next ? suggestAccountName(next, existingIds) : '');
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onAdd(id, companyId, credentials)) {
      setCompanyId('');
      setId('');
      setNameTyped(false);
      setCredentials({});
    }
  }

  return (
    <form className="form-row" onSubmit={submit} autoComplete="off">
      <label className="field">
        <span>Bank or card</span>
        <select value={companyId} required onChange={(event) => chooseCompany(event.target.value)}>
          <option value="">Choose…</option>
          {COMPANY_OPTIONS.map((option) => (
            <option key={option.id} value={option.id}>
              {option.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Name (fixed once added)</span>
        <input
          value={id}
          required
          minLength={2}
          placeholder="e.g. cal_david"
          onChange={(event) => {
            setId(toAccountName(event.target.value));
            setNameTyped(event.target.value !== '');
          }}
        />
      </label>
      {company && <LoginFieldInputs company={company} values={credentials} onChange={setCredentials} />}
      <button type="submit" disabled={pending}>
        Add account
      </button>
    </form>
  );
}
