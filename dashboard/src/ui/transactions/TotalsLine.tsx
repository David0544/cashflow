import { excludedCategoryIds, formatMoney, moneySign, totals, type HomeTransaction } from '../../home/home-view.js';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  /** The rows shown, after the filters. */
  transactions: readonly HomeTransaction[];
  categories: readonly CategoryDef[];
}

/**
 * Money out, money in and net of the rows shown, on one line: out in red, in in green, net by
 * its sign. Categories left out of totals count for none, as on Home (ADR-020).
 */
export function TotalsLine({ transactions, categories }: Props) {
  const t = useT();
  const { out, in: income, net } = totals(transactions, excludedCategoryIds(categories));
  return (
    <p className="totals-line">
      <span>
        {t.home.moneyOut} <strong className="ltr money-out">{formatMoney(out)}</strong>
      </span>
      <span>
        {t.home.moneyIn} <strong className="ltr money-in">{formatMoney(income)}</strong>
      </span>
      <span>
        {t.home.net} <strong className={`ltr money-net ${moneySign(net)}`}>{formatMoney(net)}</strong>
      </span>
    </p>
  );
}
