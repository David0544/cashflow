import type { useAccountNames } from '../../admin/useAccountNames.js';
import { CardNameRow } from './CardNameRow.js';
import { useT } from '../../i18n/LanguageProvider.js';

type Props = ReturnType<typeof useAccountNames>;

/**
 * Settings tab's Cards section: every account and card the scrapes found, each with a name
 * field. A name replaces "login ··digits" on the Home tab; clearing it brings that back.
 */
export function CardsSection({ accounts, error, savingId, rename }: Props) {
  const t = useT();
  const m = t.settings;
  return (
    <section>
      <h2>{m.cards}</h2>
      <p className="muted">{m.cardsIntro}</p>
      {error && <p className="error">{error}</p>}
      {accounts === undefined ? (
        <p className="muted">{t.common.loading}</p>
      ) : accounts.length === 0 ? (
        <p className="muted">{m.noAccounts}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{m.login}</th>
                <th>{m.number}</th>
                <th>{m.name}</th>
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
