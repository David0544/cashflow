import { useState } from 'react';
import { accountLabel, accountLabels, formatAmount, formatDay, sortAccounts } from '../../home/home-view.js';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  EMPTY_FILTERS,
  filterTransactions,
  NEEDS_CATEGORY,
  needsCategory,
  NOT_CATEGORIZED,
  resetManualQuestion,
  type TransactionFilters
} from '../../transactions/transactions-view.js';
import { useTransactions } from '../../transactions/useTransactions.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { CategorySelect } from './CategorySelect.js';
import { ResetManualDialog } from './ResetManualDialog.js';

/**
 * Transactions tab (ADR-013): every transaction with its category, for admins and
 * viewers. Admins set a transaction's category manually with the dropdown, and
 * categorize selected rows from the name map.
 */
export function TransactionsScreen({ isAdmin }: { isAdmin: boolean }) {
  const data = useTransactions();
  const { range, setRange, all, transactions, accounts, selected, saving, running, error, message } = data;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [question, setQuestion] = useState<string>();
  const labelOf = accountLabels(accounts);
  const rows = filterTransactions(transactions ?? [], filters);
  const rowIds = rows.map((tx) => tx.id);
  const allChecked = rows.length > 0 && rowIds.every((id) => selected.has(id));
  const setFilter = (change: Partial<TransactionFilters>) => setFilters((current) => ({ ...current, ...change }));

  const categorize = () => {
    const asked = resetManualQuestion((all ?? []).filter((tx) => selected.has(tx.id)));
    if (asked) {
      setQuestion(asked);
    } else {
      void data.categorizeSelected(false);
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
              disabled={running || selected.size === 0}
              title="Categorize the checked rows as if new, from the name map; names not in it go to the AI"
              onClick={categorize}
            >
              {running ? 'Categorizing…' : `Categorize selected (${selected.size})`}
            </button>
          </div>
        )}
      </div>
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {transactions === undefined ? (
        <p className="muted">Loading…</p>
      ) : (
        <table className="table tx-table">
          <thead>
            <tr>
              {isAdmin && (
                <th className="tx-select">
                  <input type="checkbox" checked={allChecked} onChange={(event) => data.select(rowIds, event.target.checked)} />
                </th>
              )}
              <th>Date</th>
              <th>Description</th>
              <th className="amount">Amount</th>
              <th>Account</th>
              <th>Category</th>
              <th>By</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((tx) => {
              const shown = tx.classification;
              return (
                <tr key={tx.id} className={needsCategory(tx) ? 'needs-category' : undefined}>
                  {isAdmin && (
                    <td className="tx-select">
                      <input type="checkbox" checked={selected.has(tx.id)} onChange={(event) => data.select([tx.id], event.target.checked)} />
                    </td>
                  )}
                  <td className="tx-date muted">{formatDay(tx.date)}</td>
                  <td className="tx-desc" dir="auto">
                    {tx.description}
                  </td>
                  <td className="amount tx-amount">{formatAmount(tx.signedAmount, tx.chargedCurrency)}</td>
                  <td className="tx-account muted">{labelOf(tx.accountId)}</td>
                  <td className="tx-category">
                    {isAdmin ? (
                      <CategorySelect value={shown?.category} disabled={saving.has(tx.id)} onChange={(category) => void data.setCategory(tx.id, category)} />
                    ) : shown?.category ? (
                      CATEGORY_LABELS[shown.category]
                    ) : (
                      <span className="muted">{shown ? 'Needs category' : '—'}</span>
                    )}
                  </td>
                  <td className="tx-by">
                    {shown &&
                      (shown.byUser ? (
                        <span className="badge" title="Set manually">
                          Manual
                        </span>
                      ) : (
                        <span className="badge" title="From the name map, filled by the AI">
                          AI
                        </span>
                      ))}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="muted">
        {rows.length} of {transactions?.length ?? 0} transactions shown{isAdmin && ` · ${selected.size} selected`}
      </p>

      {question && (
        <ResetManualDialog
          question={question}
          onCancel={() => setQuestion(undefined)}
          onChoose={(resetManual) => {
            setQuestion(undefined);
            void data.categorizeSelected(resetManual);
          }}
        />
      )}
    </main>
  );
}
