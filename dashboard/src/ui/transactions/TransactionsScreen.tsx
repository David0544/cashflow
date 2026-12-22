import { useState } from 'react';
import { accountLabel, accountLabels, formatAmount, formatDay, sortAccounts, type HomeTransaction } from '../../home/home-view.js';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  EMPTY_FILTERS,
  filterTransactions,
  isAskEachTimeRow,
  askEachTimeQuestion,
  NEEDS_CATEGORY,
  needsCategory,
  NOT_CATEGORIZED,
  SOURCE_LABELS,
  categorizeQuestion,
  type AskEachTimeQuestion,
  type TransactionFilters
} from '../../transactions/transactions-view.js';
import { useTransactions } from '../../transactions/useTransactions.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { CategorySelect } from './CategorySelect.js';
import { AskEachTimeDialog } from './AskEachTimeDialog.js';

/**
 * Transactions tab (ADR-013): every transaction with its category, for admins and
 * viewers. Admins change a name's category with the dropdown, and mark names whose
 * transactions each need their own category (ask each time).
 */
export function TransactionsScreen({ isAdmin }: { isAdmin: boolean }) {
  const data = useTransactions(isAdmin);
  const { range, setRange, all, transactions, accounts, names, selected, saving, running, error, message } = data;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [asking, setAsking] = useState<{ tx: HomeTransaction; askEachTime: boolean; question: AskEachTimeQuestion }>();
  const labelOf = accountLabels(accounts);
  const rows = filterTransactions(transactions ?? [], filters);
  const rowIds = rows.map((tx) => tx.id);
  const allChecked = rows.length > 0 && rowIds.every((id) => selected.has(id));
  const categorize = () => {
    const chosen = (all ?? []).filter((tx) => selected.has(tx.id));
    if (window.confirm(categorizeQuestion(chosen))) {
      void data.categorizeSelected();
    }
  };
  const setFilter = (change: Partial<TransactionFilters>) => setFilters((current) => ({ ...current, ...change }));

  const flip = (tx: HomeTransaction, askEachTime: boolean) => {
    const question = askEachTimeQuestion(tx, all ?? [], askEachTime);
    if ('error' in question) {
      data.showError(question.error);
    } else {
      setAsking({ tx, askEachTime, question });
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
              title="Categorize the checked rows as if new: from the name map as it is now; names not in it go to the AI"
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
        <table className="table">
          <thead>
            <tr>
              {isAdmin && (
                <th>
                  <input type="checkbox" checked={allChecked} onChange={(event) => data.select(rowIds, event.target.checked)} />
                </th>
              )}
              <th>Date</th>
              <th>Description</th>
              <th className="amount">Amount</th>
              <th>Account</th>
              <th>Category</th>
              <th>By</th>
              {isAdmin && <th title="Each transaction with this name needs its own category">Ask each time</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((tx) => {
              const shown = tx.classification;
              const askEachTime = isAskEachTimeRow(tx, names);
              return (
                <tr key={tx.id} className={needsCategory(tx) ? 'needs-category' : undefined}>
                  {isAdmin && (
                    <td>
                      <input type="checkbox" checked={selected.has(tx.id)} onChange={(event) => data.select([tx.id], event.target.checked)} />
                    </td>
                  )}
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
                      <input type="checkbox" checked={askEachTime} disabled={saving.has(tx.id)} onChange={() => flip(tx, !askEachTime)} />
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="muted">
        {rows.length} of {transactions?.length ?? 0} transactions shown{isAdmin && ` · ${selected.size} selected`}
      </p>

      {asking && (
        <AskEachTimeDialog
          question={asking.question}
          onCancel={() => setAsking(undefined)}
          onChoose={(history) => {
            setAsking(undefined);
            void data.setAskEachTime(asking.tx.id, asking.askEachTime, history);
          }}
        />
      )}
    </main>
  );
}
