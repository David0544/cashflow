import { useState } from 'react';
import { accountLabel, accountLabels, formatAmount, formatDay, sortAccounts, type HomeTransaction } from '../../home/home-view.js';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  EMPTY_FILTERS,
  filterTransactions,
  isManualOnlyRow,
  manualOnlyQuestion,
  NEEDS_CATEGORY,
  needsCategory,
  NOT_CATEGORIZED,
  SOURCE_LABELS,
  uncategorizedCount,
  type ManualOnlyQuestion,
  type TransactionFilters
} from '../../transactions/transactions-view.js';
import { useTransactions } from '../../transactions/useTransactions.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { CategorySelect } from './CategorySelect.js';
import { ManualOnlyDialog } from './ManualOnlyDialog.js';

/**
 * Transactions tab (ADR-013): every transaction with its category, for admins and
 * viewers. Admins change a name's category with the dropdown, and mark names whose
 * transactions each need their own category (manual-only).
 */
export function TransactionsScreen({ isAdmin }: { isAdmin: boolean }) {
  const data = useTransactions(isAdmin);
  const { range, setRange, all, transactions, accounts, names, saving, running, error, message } = data;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [asking, setAsking] = useState<{ tx: HomeTransaction; manualOnly: boolean; question: ManualOnlyQuestion }>();
  const labelOf = accountLabels(accounts);
  const rows = filterTransactions(transactions ?? [], filters);
  const uncategorized = uncategorizedCount(all ?? []);
  const setFilter = (change: Partial<TransactionFilters>) => setFilters((current) => ({ ...current, ...change }));

  const flip = (tx: HomeTransaction, manualOnly: boolean) => {
    const question = manualOnlyQuestion(tx, all ?? [], manualOnly);
    if ('error' in question) {
      data.showError(question.error);
    } else {
      setAsking({ tx, manualOnly, question });
    }
  };

  return (
    <main className="page wide">
      <div className="section-header">
        <h1>Transactions</h1>
        <DateRangeFilter range={range} onChange={setRange} />
      </div>

      <div className="form-row">
        <label className="field">
          Description
          <input dir="auto" value={filters.text} placeholder="contains…" onChange={(event) => setFilter({ text: event.target.value })} />
        </label>
        <label className="field">
          Account
          <select value={filters.accountId} onChange={(event) => setFilter({ accountId: event.target.value })}>
            <option value="">All</option>
            {sortAccounts(accounts).map((account) => (
              <option key={account.id} value={account.id}>
                {accountLabel(account)}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Category
          <select value={filters.category} onChange={(event) => setFilter({ category: event.target.value as TransactionFilters['category'] })}>
            <option value="">All</option>
            <option value={NEEDS_CATEGORY}>Needs category</option>
            <option value={NOT_CATEGORIZED}>Not categorized</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
        {isAdmin && (
          <div className="actions start">
            <button
              disabled={running || uncategorized === 0}
              title="Categorize every transaction without a category: names already known from the map, new names by the AI"
              onClick={() => void data.categorizePending()}
            >
              {running ? 'Categorizing…' : `Categorize new (${uncategorized})`}
            </button>
          </div>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {transactions === undefined ? (
        <p className="muted">Loading…</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th className="amount">Amount</th>
              <th>Account</th>
              <th>Category</th>
              <th>By</th>
              {isAdmin && <th title="Each transaction with this name needs its own category">Manual only</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((tx) => {
              const shown = tx.classification;
              const manualOnly = isManualOnlyRow(tx, names);
              return (
                <tr key={tx.id} className={needsCategory(tx) ? 'needs-category' : undefined}>
                  <td>{formatDay(tx.date)}</td>
                  <td dir="auto">{tx.description}</td>
                  <td className="amount">{formatAmount(tx.signedAmount, tx.chargedCurrency)}</td>
                  <td className="muted">{labelOf(tx.accountId)}</td>
                  <td>
                    {isAdmin ? (
                      <CategorySelect value={shown?.category} disabled={saving.has(tx.id)} onChange={(category) => void data.setCategory(tx.id, category)} />
                    ) : shown?.category ? (
                      CATEGORY_LABELS[shown.category]
                    ) : (
                      <span className="muted">{shown ? 'Needs category' : '—'}</span>
                    )}
                  </td>
                  <td>{shown && <span className="badge">{SOURCE_LABELS[shown.source]}</span>}</td>
                  {isAdmin && (
                    <td>
                      <input type="checkbox" checked={manualOnly} disabled={saving.has(tx.id)} onChange={() => flip(tx, !manualOnly)} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="muted">
        {rows.length} of {transactions?.length ?? 0} transactions shown
      </p>

      {asking && (
        <ManualOnlyDialog
          question={asking.question}
          onCancel={() => setAsking(undefined)}
          onChoose={(history) => {
            setAsking(undefined);
            void data.setManualOnly(asking.tx.id, asking.manualOnly, history);
          }}
        />
      )}
    </main>
  );
}
