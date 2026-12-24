import { useEffect, useState } from 'react';
import { accountLabel, accountLabels, categoryLabel, formatAmount, formatDay, sortAccounts } from '../../home/home-view.js';
import {
  EMPTY_FILTERS,
  filterTransactions,
  NEEDS_CATEGORY,
  needsCategory,
  NO_SUB_CATEGORY,
  NOT_CATEGORIZED,
  resetManualQuestion,
  resetQuestion,
  sharedNote,
  shownSelection,
  type TransactionFilters
} from '../../transactions/transactions-view.js';
import { subCategoriesOf, subCategoryLabel } from '../../transactions/categories-view.js';
import { ruleActionLabel, ruleLines } from '../../transactions/rules-view.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import { useTransactions } from '../../transactions/useTransactions.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { useRowSelection } from '../useRowSelection.js';
import { TransactionNote } from '../TransactionNote.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { NoteDialog } from './NoteDialog.js';
import { ResetManualDialog } from './ResetManualDialog.js';
import { RulesDialog } from './RulesDialog.js';
import { SelectionActions } from './SelectionActions.js';

/**
 * Transactions tab (ADR-013): every transaction with its category (read-only), for
 * admins and viewers. Admins select rows as in a file manager (useRowSelection: a click
 * selects one, Ctrl-click adds one, Shift-click a range; on a phone a long press starts
 * selection mode), only among the rows shown, and act on them in SelectionActions: set one category
 * manually, categorize them from the name map, reset them, or write a note on them
 * (NoteDialog), shown under the memo. Each row's own button creates or edits its name's
 * rule (RulesDialog), one rule at a time.
 */
export function TransactionsScreen({ isAdmin }: { isAdmin: boolean }) {
  const data = useTransactions(isAdmin);
  const { categories } = useCategoryList();
  const { range, setRange, all, transactions, accounts, selected, busy, error, message } = data;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [question, setQuestion] = useState<string>();
  // Reset's confirmation question while it is open.
  const [resetAsk, setResetAsk] = useState<string>();
  // The note dialog's starting text while it is open.
  const [noteStart, setNoteStart] = useState<string>();
  const labelOf = accountLabels(accounts);
  const rows = filterTransactions(transactions ?? [], filters);
  const rowIds = rows.map((tx) => tx.id);
  const { selecting, rowProps } = useRowSelection(rowIds, selected, data.setSelected);
  // A filter or the date range hiding selected rows deselects them, so actions reach only what is shown.
  const shownKey = rowIds.join('\n');
  useEffect(() => {
    const shown = shownSelection(selected, rowIds);
    if (shown !== selected) {
      data.setSelected(new Set(shown));
    }
    // Runs when the shown rows change; a click only ever selects shown rows.
  }, [shownKey]);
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
          <select
            value={filters.category}
            onChange={(event) => setFilter({ category: event.target.value as TransactionFilters['category'], subCategory: '' })}
          >
            <option value="">All</option>
            <option value={NEEDS_CATEGORY}>Needs category</option>
            <option value={NOT_CATEGORIZED}>Not categorized</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Sub-category
          <select
            value={filters.subCategory}
            disabled={!categories.some((category) => category.id === filters.category)}
            title="Pick a category first"
            onChange={(event) => setFilter({ subCategory: event.target.value })}
          >
            <option value="">All</option>
            <option value={NO_SUB_CATEGORY}>No sub-category</option>
            {subCategoriesOf(categories, filters.category).map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Direction
          <select value={filters.direction} onChange={(event) => setFilter({ direction: event.target.value as TransactionFilters['direction'] })}>
            <option value="">All</option>
            <option value="credit">Money in</option>
            <option value="debit">Money out</option>
          </select>
        </label>
        <label className="field">
          Amount from
          <input
            className="amount-input"
            inputMode="decimal"
            value={filters.minAmount}
            placeholder="any"
            title="Positive numbers match by size, charges and refunds alike; a negative number compares amounts with their sign (-500 to -100: charges of 100 to 500)"
            onChange={(event) => setFilter({ minAmount: event.target.value })}
          />
        </label>
        <label className="field">
          Amount to
          <input
            className="amount-input"
            inputMode="decimal"
            value={filters.maxAmount}
            placeholder="any"
            title="Positive numbers match by size, charges and refunds alike; a negative number compares amounts with their sign (-500 to -100: charges of 100 to 500)"
            onChange={(event) => setFilter({ maxAmount: event.target.value })}
          />
        </label>
      </div>
      {isAdmin && (
        <SelectionActions
          selectedCount={selected.size}
          shownCount={rows.length}
          busy={busy}
          onSetCategory={(category, subCategory) => void data.setCategory(category, subCategory)}
          onCategorize={categorize}
          onReset={() => setResetAsk(resetQuestion((all ?? []).filter((tx) => selected.has(tx.id))))}
          onNote={() => setNoteStart(sharedNote((all ?? []).filter((tx) => selected.has(tx.id))))}
          onSelectAll={() => data.select(rowIds, true)}
          onClear={() => data.select([...selected], false)}
        />
      )}
      {selecting && <p className="muted small">Selection mode: tap rows to add or remove them; Clear to finish.</p>}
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
              {isAdmin && <th>Rule</th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((tx) => {
              const shown = tx.classification;
              return (
                <tr
                  key={tx.id}
                  className={[needsCategory(tx) && 'needs-category', isAdmin && 'selectable', selected.has(tx.id) && 'selected'].filter(Boolean).join(' ') || undefined}
                  {...(isAdmin ? rowProps(tx.id) : {})}
                >
                  <td className="tx-date muted">{formatDay(tx.date)}</td>
                  <td className="tx-desc" dir="auto">
                    {tx.description}
                    {tx.memo && <div className="muted small">{tx.memo}</div>}
                    <TransactionNote note={tx.note} />
                  </td>
                  <td className="amount tx-amount">{formatAmount(tx.signedAmount, tx.chargedCurrency)}</td>
                  <td className="tx-account muted">{labelOf(tx.accountId)}</td>
                  <td className="tx-category">
                    {shown?.category ? (
                      <>
                        {categoryLabel(shown.category, categories)}
                        {shown.subCategory && <span className="muted"> · {subCategoryLabel(categories, shown.category, shown.subCategory)}</span>}
                      </>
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
                  {isAdmin && (
                    <td className="tx-rule">
                      <button
                        className="link small"
                        disabled={!data.nameMap || tx.description.trim() === '' || data.busy !== undefined}
                        title="Create or edit the rule for this transaction's name"
                        // A click on the row toggles its selection; this button only opens the dialog.
                        onClick={(event) => {
                          event.stopPropagation();
                          data.openRule(tx.id);
                        }}
                      >
                        {data.nameMap ? ruleActionLabel(tx, data.nameMap) : 'Rule'}
                      </button>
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

      {data.ruleTx && data.nameMap && ruleLines([data.ruleTx], all ?? [], data.nameMap).map((line) => (
        <RulesDialog
          key={line.name}
          line={line}
          all={all ?? []}
          selectedIds={new Set([data.ruleTx!.id])}
          categories={categories}
          onCancel={data.closeRule}
          onApply={(edits) => void data.editRule(edits)}
        />
      ))}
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
      {noteStart !== undefined && (
        <NoteDialog
          count={selected.size}
          initial={noteStart}
          onCancel={() => setNoteStart(undefined)}
          onSave={(note) => {
            setNoteStart(undefined);
            void data.setNote(note);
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
