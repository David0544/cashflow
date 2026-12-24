import { formatMoney, totals, type HomeTransaction } from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  transactions: HomeTransaction[];
  /** Categories left out of totals (ADR-020). */
  excluded: ReadonlySet<string>;
  leftOutCount: number;
}

/** Money out, money in and net for the range, as three tiles. */
export function TotalsSection({ transactions, excluded, leftOutCount }: Props) {
  const t = useT();
  const { out, in: income, net, pendingCount } = totals(transactions, excluded);

  return (
    <section>
      <div className="tiles">
        <div className="tile">
          <span className="muted">{t.home.moneyOut}</span>
          <strong>{formatMoney(out)}</strong>
        </div>
        <div className="tile">
          <span className="muted">{t.home.moneyIn}</span>
          <strong>{formatMoney(income)}</strong>
        </div>
        <div className="tile">
          <span className="muted">{t.home.net}</span>
          <strong>{formatMoney(net)}</strong>
        </div>
      </div>
      <p className="muted">
        {t.home.summary(transactions.length)}
        {pendingCount > 0 && t.home.stillPending(pendingCount)}
        {leftOutCount > 0 && t.home.leftOutOfTotals(leftOutCount)}
      </p>
    </section>
  );
}
