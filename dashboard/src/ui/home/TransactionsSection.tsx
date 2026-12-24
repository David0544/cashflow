import { categoryLabel, formatAmount, formatDay, UNCATEGORIZED, type HomeTransaction } from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import { TransactionNote } from '../TransactionNote.js';

interface Props {
  title: string;
  transactions: HomeTransaction[];
  labelOf: (accountId: string) => string;
  /** Show amounts with their sign, for a list mixing money in and out. */
  signed?: boolean;
}

/** A list of transactions (income, outgoing, or left out of totals), newest first. */
export function TransactionsSection({ title, transactions, labelOf, signed = false }: Props) {
  const { categories } = useCategoryList();
  const t = useT();
  return (
    <section>
      <h2>
        {title} <span className="muted">({transactions.length})</span>
      </h2>
      {transactions.length === 0 ? (
        <p className="muted">{t.home.noneInRange}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{t.home.date}</th>
                <th>{t.home.description}</th>
                <th>{t.home.category}</th>
                <th>{t.home.account}</th>
                <th className="amount">{t.home.amount}</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{formatDay(tx.date)}</td>
                  <td>
                    {tx.description}
                    {tx.status === 'pending' && <span className="badge invited">{t.home.pending}</span>}
                    {tx.memo && <div className="muted small">{tx.memo}</div>}
                    <TransactionNote note={tx.note} />
                  </td>
                  <td>{categoryLabel(tx.classification?.category ?? UNCATEGORIZED, categories, t.common.uncategorized)}</td>
                  <td className="muted">{labelOf(tx.accountId)}</td>
                  <td className="amount">{formatAmount(signed ? tx.signedAmount : Math.abs(tx.signedAmount), tx.chargedCurrency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
