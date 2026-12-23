import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import { accountLabel, accountLabels, formatAmount, formatDay, sortAccounts } from '../../home/home-view.js';
import {
  CATEGORIES,
  CATEGORY_LABELS,
  clickSelection,
  EMPTY_FILTERS,
  filterTransactions,
  NEEDS_CATEGORY,
  needsCategory,
  NOT_CATEGORIZED,
  resetManualQuestion,
  resetQuestion,
  type TransactionFilters
} from '../../transactions/transactions-view.js';
import { ruleLines } from '../../transactions/rules-view.js';
import { useTransactions } from '../../transactions/useTransactions.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { ResetManualDialog } from './ResetManualDialog.js';
import { RulesDialog } from './RulesDialog.js';
import { SelectionActions } from './SelectionActions.js';

/**
 * Transactions tab (ADR-013): every transaction with its category (read-only), for
 * admins and viewers. Admins select rows (a click selects one, shift-click a block;
 * selected rows are highlighted) and act on them in SelectionActions: set one category
 * manually, edit their names' rules (RulesDialog), categorize them from the name map, or
 * reset them.
 */
export function TransactionsScreen({ isAdmin }: { isAdmin: boolean }) {
  const data = useTransactions();
  const { range, setRange, all, transactions, accounts, selected, busy, error, message } = data;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [question, setQuestion] = useState<string>();
  // Reset's confirmation question while it is open.
  const [resetAsk, setResetAsk] = useState<string>();
  const labelOf = accountLabels(accounts);
  const rows = filterTransactions(transactions ?? [], filters);
  const rowIds = rows.map((tx) => tx.id);
  // The row last clicked, where a shift-click's block starts.
  const [anchor, setAnchor] = useState<string>();
  const setFilter = (change: Partial<TransactionFilters>) => setFilters((current) => ({ ...current, ...change }));

  const toggleRow = (id: string, shift: boolean) => {
    const { ids, on } = clickSelection(rowIds, selected, id, anchor, shift);
    data.select(ids, on);
    setAnchor(id);
  };
  const onRowClick = (id: string) => (event: MouseEvent<HTMLTableRowElement>) => {
    // The category dropdown works on its own; it does not select the row.
    if (!(event.target as HTMLElement).closest('select, button, a, input')) {
      toggleRow(id, event.shiftKey);
    }
  };
  const onRowKey = (id: string) => (event: KeyboardEvent<HTMLTableRowElement>) => {
    if (event.target === event.currentTarget && (event.key === ' ' || event.key === 'Enter')) {
      event.preventDefault();
      toggleRow(id, event.shiftKey);
    }
  };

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
      </div>
      {isAdmin && (
        <SelectionActions
          selectedCount={selected.size}
          shownCount={rows.length}
          busy={busy}
          onSetCategory={(category) => void data.setCategory(category)}
          onCategorize={categorize}
          onEditRules={() => void data.openRules()}
          onReset={() => setResetAsk(resetQuestion((all ?? []).filter((tx) => selected.has(tx.id))))}
          onSelectAll={() => data.select(rowIds, true)}
          onClear={() => data.select([...selected], false)}
        />
      )}
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {transactions === undefined ? (
        <p className="muted">Loading…</p>
      ) : (
        <table className="table tx-table">
          <thead>
            <tr>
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
                <tr
                  key={tx.id}
                  className={[needsCategory(tx) && 'needs-category', isAdmin && 'selectable', selected.has(tx.id) && 'selected'].filter(Boolean).join(' ') || undefined}
                  aria-selected={isAdmin ? selected.has(tx.id) : undefined}
                  tabIndex={isAdmin ? 0 : undefined}
                  // Keeps a shift-click from selecting the page's text.
                  onMouseDown={isAdmin ? (event) => event.shiftKey && event.preventDefault() : undefined}
                  onClick={isAdmin ? onRowClick(tx.id) : undefined}
                  onKeyDown={isAdmin ? onRowKey(tx.id) : undefined}
                >
                  <td className="tx-date muted">{formatDay(tx.date)}</td>
                  <td className="tx-desc" dir="auto">
                    {tx.description}
                  </td>
                  <td className="amount tx-amount">{formatAmount(tx.signedAmount, tx.chargedCurrency)}</td>
                  <td className="tx-account muted">{labelOf(tx.accountId)}</td>
                  <td className="tx-category">
                    {shown?.category ? (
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
                      ) : shown.byRule ? (
                        <span className="badge" title="From a rule you set in Edit rules">
                          Rule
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

      {data.nameMap && (
        <RulesDialog
          lines={ruleLines(
            (all ?? []).filter((tx) => selected.has(tx.id)),
            all ?? [],
            data.nameMap
          )}
          all={all ?? []}
          selectedIds={selected}
          onCancel={data.closeRules}
          onApply={(edits) => void data.editRules(edits)}
        />
      )}
      {resetAsk && (
        <ConfirmDialog
          question={resetAsk}
          confirmLabel="Reset"
          onCancel={() => setResetAsk(undefined)}
          onConfirm={() => {
            setResetAsk(undefined);
            void data.resetCategory();
          }}
        />
      )}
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
