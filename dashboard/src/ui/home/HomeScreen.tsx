import { useState } from 'react';
import { accountLabels, excludedCategoryIds, monthRange, sortAccounts, splitByDirection, type DateRange } from '../../home/home-view.js';
import { useHomeData } from '../../home/useHomeData.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import { AccountsSection } from './AccountsSection.js';
import { CategorySection } from './CategorySection.js';
import { DateRangeFilter } from './DateRangeFilter.js';
import { TotalsSection } from './TotalsSection.js';
import { TransactionsSection } from './TransactionsSection.js';

/**
 * Home tab (admins and viewers): totals, spending by category, income and outgoing
 * transactions for a date range (default: this month), and each account's next charge.
 * Transactions of a category left out of totals (ADR-020) count nowhere and are listed
 * apart. Everything is live: a scrape or categorization shows without a refresh.
 */
export function HomeScreen() {
  const t = useT();
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const { transactions, accounts, charges, error } = useHomeData(range);
  const labelOf = accountLabels(accounts ?? []);
  const excluded = excludedCategoryIds(useCategoryList().categories);
  const { income, outgoing, leftOut } = splitByDirection(transactions ?? [], excluded);

  return (
    <main className="page">
      <div className="section-header">
        <h1>{t.home.title}</h1>
        <DateRangeFilter range={range} onChange={setRange} />
      </div>
      {error && <p className="error">{error}</p>}
      {transactions === undefined ? (
        <p className="muted">{t.common.loading}</p>
      ) : (
        <>
          <TotalsSection transactions={transactions} excluded={excluded} leftOutCount={leftOut.length} />
          <CategorySection transactions={transactions} excluded={excluded} />
          <TransactionsSection title={t.home.income} transactions={income} labelOf={labelOf} />
          <TransactionsSection title={t.home.outgoing} transactions={outgoing} labelOf={labelOf} />
          {leftOut.length > 0 && <TransactionsSection title={t.home.leftOut} transactions={leftOut} labelOf={labelOf} signed />}
        </>
      )}
      {accounts && <AccountsSection accounts={sortAccounts(accounts)} charges={charges} />}
    </main>
  );
}
