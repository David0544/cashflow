import { formatDateTime } from '../../format.js';
import { accountLabel, formatAmount, isStale, type HomeAccount } from '../../home/home-view.js';

interface Props {
  accounts: HomeAccount[];
}

/** Each account or card: its balance when the bank reports one, and when it was last scraped. */
export function AccountsSection({ accounts }: Props) {
  const now = new Date();

  return (
    <section>
      <h2>Accounts</h2>
      {accounts.length === 0 ? (
        <p className="muted">No accounts scraped yet.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Account</th>
              <th className="amount">Balance</th>
              <th>Last updated</th>
            </tr>
          </thead>
          <tbody>
            {accounts.map((account) => (
              <tr key={account.id}>
                <td>{accountLabel(account)}</td>
                <td className="amount">{account.balance === null ? '—' : formatAmount(account.balance, account.currency)}</td>
                <td>
                  {formatDateTime(account.lastUpdatedIso)}
                  {isStale(account.lastUpdatedIso, now) && <span className="badge invited">stale</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
