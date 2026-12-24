import { categoryLabel, formatAmount, formatDay, UNCATEGORIZED, type HomeTransaction } from '../../home/home-view.js';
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
  return (
    <section>
      <h2>
        {title} <span className="muted">({transactions.length})</span>
      </h2>
      {transactions.length === 0 ? (
        <p className="muted">None in this range.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Description</th>
                <th>Category</th>
                <th>Account</th>
                <th className="amount">Amount</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((tx) => (
                <tr key={tx.id}>
                  <td>{formatDay(tx.date)}</td>
                  <td>
                    {tx.description}
                    {tx.status === 'pending' && <span className="badge invited">pending</span>}
                    {tx.memo && <div className="muted small">{tx.memo}</div>}
                    <TransactionNote note={tx.note} />
                  </td>
                  <td>{categoryLabel(tx.classification?.category ?? UNCATEGORIZED, categories)}</td>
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
