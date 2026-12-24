import { useState } from 'react';
import type { CredentialSummary } from '../../../../functions/src/credentials/api.js';
import type { TrustView } from '../../admin/commands-view.js';

interface Props {
  /** The accounts whose bank needs a device trust (trustAccounts). */
  accounts: CredentialSummary[];
  /** Each account's trust state; one already in progress cannot be picked. */
  trustOf: (accountId: string) => TrustView;
  onTrust: (accountId: string) => void;
  onCancel: () => void;
}

/**
 * Trust device… (ADR-017): picks the one account whose bank should trust the NAS. The SMS
 * code is then typed in that account's row, where the trust's progress shows.
 */
export function TrustDialog({ accounts, trustOf, onTrust, onCancel }: Props) {
  const free = accounts.filter((account) => trustOf(account.id).kind === 'idle');
  const [picked, setPicked] = useState(free[0]?.id);

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label="Trust device" onClick={(event) => event.stopPropagation()}>
        <h3>Trust device</h3>
        <p>
          The NAS will log in to the bank, and the bank will send an SMS code to your phone. Keep this page open to type
          the code in the account's row.
        </p>
        <fieldset className="choices">
          <legend>Account</legend>
          {accounts.map((account) => {
            const busy = trustOf(account.id).kind !== 'idle';
            return (
              <label key={account.id} className="choice">
                <input
                  type="radio"
                  name="trust-account"
                  disabled={busy}
                  checked={picked === account.id}
                  onChange={() => setPicked(account.id)}
                />
                <span>
                  {account.id} <span className="muted">· {account.companyName}</span>
                  {busy && <span className="muted small choice-note">A trust is already in progress.</span>}
                </span>
              </label>
            );
          })}
        </fieldset>
        <div className="actions">
          <button disabled={picked === undefined} onClick={() => picked && onTrust(picked)}>
            Start
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
