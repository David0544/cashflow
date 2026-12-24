import { categoryLabel, formatMoney, spendingByCategory, type HomeTransaction } from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';

interface Props {
  transactions: HomeTransaction[];
  /** Categories left out of totals (ADR-020). */
  excluded: ReadonlySet<string>;
}

/** Money out per category with a bar for its share of ILS spending. */
export function CategorySection({ transactions, excluded }: Props) {
  const rows = spendingByCategory(transactions, excluded);
  const { categories } = useCategoryList();
  const t = useT();

  return (
    <section>
      <h2>{t.home.spendingByCategory}</h2>
      {rows.length === 0 ? (
        <p className="muted">{t.home.noMoneyOut}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <tbody>
              {rows.map((row) => (
                <tr key={row.category}>
                  <td>{categoryLabel(row.category, categories, t.common.uncategorized)}</td>
                  <td className="bar-cell">
                    <div className="bar" style={{ width: `${Math.round(row.share * 100)}%` }} />
                  </td>
                  <td className="amount">{formatMoney(row.amount)}</td>
                  <td className="muted">{row.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
