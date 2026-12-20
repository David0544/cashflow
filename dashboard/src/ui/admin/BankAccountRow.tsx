import { useState, type FormEvent } from 'react';
import type { BankAccountSummary } from '../../../../functions/src/bank-accounts/api.js';
import { companyById, filledFields, type LastScrape } from '../../admin/bank-accounts-view.js';
import { formatDateTime } from '../../format.js';
import { LoginFieldInputs } from './LoginFieldInputs.js';

interface Props {
  account: BankAccountSummary;
  lastScrape?: LastScrape;
  pending: boolean;
  onUpdateLogin: (credentials: Record<string, string>) => Promise<boolean>;
  onRemove: () => void;
}

/**
 * One account: name, bank, masked login, last scrape result, and Change login / Remove.
 * Change login opens a form under the row; empty fields keep their stored values.
 */
export function BankAccountRow({ account, lastScrape, pending, onUpdateLogin, onRemove }: Props) {
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const company = companyById(account.companyId);

  function close() {
    setEditing(false);
    setValues({});
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onUpdateLogin(filledFields(values))) {
      close();
    }
  }

  return (
    <>
      <tr>
        <td>{account.id}</td>
        <td>{account.companyName}</td>
        <td className="muted">{account.maskedLogin}</td>
        <td>
          {lastScrape === undefined ? (
            <span className="muted">Not yet</span>
          ) : lastScrape.result.status === 'ok' ? (
            <span className="badge active">✓ {formatDateTime(lastScrape.atIso)}</span>
          ) : (
            <span className="badge disabled" title={lastScrape.result.message}>
              ✗ {formatDateTime(lastScrape.atIso)}
            </span>
          )}
        </td>
        <td className="actions">
          {company && (
            <button disabled={pending} onClick={() => (editing ? close() : setEditing(true))}>
              {editing ? 'Cancel' : 'Change login'}
            </button>
          )}
          <button
            className="danger"
            disabled={pending}
            onClick={() =>
              window.confirm(`Stop scraping ${account.id}? Its transactions already saved stay.`) && onRemove()
            }
          >
            Remove
          </button>
        </td>
      </tr>
      {editing && company && (
        <tr>
          <td colSpan={5}>
            <form className="add-user" onSubmit={submit} autoComplete="off">
              <LoginFieldInputs company={company} values={values} onChange={setValues} optional />
              <button type="submit" disabled={pending}>
                Save login
              </button>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
