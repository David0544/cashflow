import type { useAccountNames } from '../../admin/useAccountNames.js';
import { CardNameRow } from './CardNameRow.js';

type Props = ReturnType<typeof useAccountNames>;

/**
 * Settings tab's Cards section: every account and card the scrapes found, each with a name
 * field. A name replaces "login ··digits" on the Home tab; clearing it brings that back.
 */
export function CardsSection({ accounts, error, savingId, rename }: Props) {
  return (
    <section>
      <h2>Cards</h2>
      <p className="muted">Cards and accounts appear here after their first scrape. Names show on the Home tab.</p>
      {error && <p className="error">{error}</p>}
      {accounts === undefined ? (
        <p className="muted">Loading…</p>
      ) : accounts.length === 0 ? (
        <p className="muted">No accounts scraped yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Login</th>
                <th>Number</th>
                <th>Name</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <CardNameRow
                  key={account.id}
                  account={account}
                  saving={savingId === account.id}
                  onSave={(name) => rename(account.id, name)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
