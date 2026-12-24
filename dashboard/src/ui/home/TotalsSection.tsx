import { formatMoney, totals, type HomeTransaction } from '../../home/home-view.js';

interface Props {
  transactions: HomeTransaction[];
  /** Categories left out of totals (ADR-020). */
  excluded: ReadonlySet<string>;
  leftOutCount: number;
}

/** Money out, money in and net for the range, as three tiles. */
export function TotalsSection({ transactions, excluded, leftOutCount }: Props) {
  const { out, in: income, net, pendingCount } = totals(transactions, excluded);

  return (
    <section>
      <div className="tiles">
        <div className="tile">
          <span className="muted">Money out</span>
          <strong>{formatMoney(out)}</strong>
        </div>
        <div className="tile">
          <span className="muted">Money in</span>
          <strong>{formatMoney(income)}</strong>
        </div>
        <div className="tile">
          <span className="muted">Net</span>
          <strong>{formatMoney(net)}</strong>
        </div>
      </div>
      <p className="muted">
        {transactions.length} transactions by purchase date
        {pendingCount > 0 && `, ${pendingCount} still pending (amounts may change)`}
        {leftOutCount > 0 && `; ${leftOutCount} left out of totals (listed below)`}
      </p>
    </section>
  );
}
