import { excludedCategoryIds, formatAmount, moneyParts, totals, type HomeTransaction, type Money } from '../../home/home-view.js';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  /** The rows shown, after the filters. */
  transactions: readonly HomeTransaction[];
  categories: readonly CategoryDef[];
}

/**
 * Money out, money in and net of the rows shown, side by side on one card: out in red, in in
 * green, and the net set apart, each of its currencies colored by its own sign. One line per
 * currency. Categories left out of totals count for none, as on Home (ADR-020).
 */
export function TotalsLine({ transactions, categories }: Props) {
  const t = useT();
  const { out, in: income, net } = totals(transactions, excludedCategoryIds(categories));
  return (
    <div className="totals-line">
      <Total title={t.home.moneyOut} kind="out" money={out} />
      <Total title={t.home.moneyIn} kind="in" money={income} />
      <Total title={t.home.net} kind="net" money={net} />
    </div>
  );
}

const signClass = (amount: number) => (amount < 0 ? 'money-out' : amount > 0 ? 'money-in' : undefined);

function Total({ title, kind, money }: { title: string; kind: 'out' | 'in' | 'net'; money: Money }) {
  const parts = moneyParts(money);
  return (
    <div className={`total total-${kind}`}>
      <span className="total-title">{title}</span>
      {parts.length === 0 ? (
        <strong className="total-amount">—</strong>
      ) : (
        parts.map(({ currency, amount }) => (
          <strong key={currency} className={`total-amount ltr ${kind === 'net' ? (signClass(amount) ?? '') : `money-${kind}`}`}>
            {formatAmount(amount, currency)}
          </strong>
        ))
      )}
    </div>
  );
}
