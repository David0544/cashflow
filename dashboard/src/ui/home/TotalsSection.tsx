import { formatMoney, totals, type HomeTransaction } from '../../home/home-view.js';

interface Props {
  transactions: HomeTransaction[];
}

/** Money out, money in and net for the range, as three tiles. */
export function TotalsSection({ transactions }: Props) {
  const { out, in: income, net, pendingCount } = totals(transactions);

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
      </p>
    </section>
  );
}
