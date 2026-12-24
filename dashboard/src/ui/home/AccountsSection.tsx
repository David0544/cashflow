import { formatDateTime } from '../../format.js';
import {
  accountLabel,
  formatAmount,
  formatDay,
  formatMoney,
  isStale,
  type AccountCharges,
  type HomeAccount
} from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  accounts: HomeAccount[];
  charges: Map<string, AccountCharges>;
}

/**
 * Each account or card: its next charge and pending purchases, when it was last scraped,
 * and its balance when a bank reports one (cards never do, so the column hides until then).
 */
export function AccountsSection({ accounts, charges }: Props) {
  const t = useT();
  const now = new Date();
  const showBalance = accounts.some((account) => account.balance !== null);

  return (
    <section>
      <h2>{t.home.accounts}</h2>
      {accounts.length === 0 ? (
        <p className="muted">{t.home.noAccounts}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t.home.account}</th>
                <th className="amount">{t.home.nextCharge}</th>
                <th className="amount">{t.home.pendingAmount}</th>
                {showBalance && <th className="amount">{t.home.balance}</th>}
                <th>{t.home.lastUpdated}</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => {
                const { next, pending } = charges.get(account.id) ?? { next: null, pending: {} };
                return (
                  <tr key={account.id}>
                    <td>{accountLabel(account)}</td>
                    <td className="amount">
                      {next ? (
                        <>
                          {formatMoney(next.amount)}
                          <div className="muted small">{t.home.chargeOn(formatDay(next.dateIso))}</div>
                        </>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="amount">{formatMoney(pending)}</td>
                    {showBalance && (
                      <td className="amount">{account.balance === null ? '—' : formatAmount(account.balance, account.currency)}</td>
                    )}
                    <td>
                      {formatDateTime(account.lastUpdatedIso)}
                      {isStale(account.lastUpdatedIso, now) && <span className="badge invited">{t.home.stale}</span>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
