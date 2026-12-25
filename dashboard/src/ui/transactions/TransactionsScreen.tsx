import { Fragment, useEffect, useState, type MouseEvent } from 'react';
import { accountLabel, accountLabels, categoryLabel, formatAmount, sortAccounts } from '../../home/home-view.js';
import {
  dayHeading,
  EMPTY_FILTERS,
  filterTransactions,
  groupByDay,
  NEEDS_CATEGORY,
  needsCategory,
  NO_SUB_CATEGORY,
  NOT_CATEGORIZED,
  resetManualQuestion,
  resetQuestion,
  selectedRows,
  shownSelection,
  type TransactionFilters
} from '../../transactions/transactions-view.js';
import { subCategoriesOf, subCategoryLabel } from '../../transactions/categories-view.js';
import { ruleLines } from '../../transactions/rules-view.js';
import { sourceLabel } from '../../transactions/transaction-edit.js';
import { useLanguage } from '../../i18n/LanguageProvider.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import { useTransactions } from '../../transactions/useTransactions.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { useBackToClose } from '../useBackToClose.js';
import { useRowSelection } from '../useRowSelection.js';
import { TransactionNote } from '../TransactionNote.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { TotalsLine } from './TotalsLine.js';
import { TransactionDialog } from './TransactionDialog.js';
import { ResetManualDialog } from './ResetManualDialog.js';
import { SelectionActions } from './SelectionActions.js';

/**
 * Transactions tab (ADR-013): every transaction with its category (read-only), for
 * admins and viewers. Admins select rows as in a file manager (useRowSelection: a click
 * selects one, Ctrl-click adds one, Shift-click a range; on a phone a long press starts
 * selection mode), only among the rows shown, and act on them in SelectionActions: set a note and
 * one category manually, categorize them from the name map, or reset them. Rows are grouped under a
 * heading per day. A double-click on a row opens TransactionDialog: its details, its note
 * (shown under the memo), its own category, and its name's rule. On a phone each row is a
 * one-line card (description, amount); its arrow opens the memo, note, category, account,
 * source and an Edit that opens the dialog.
 */
export function TransactionsScreen({ isAdmin }: { isAdmin: boolean }) {
  const data = useTransactions(isAdmin);
  const { categories } = useCategoryList();
  const { t, language } = useLanguage();
  const m = t.transactions;
  const { range, setRange, all, transactions, accounts, selected, busy, error, message } = data;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  // Categorize's and Reset's questions while open, with the rows they act on: the selected ones,
  // or the open transaction alone.
  const [question, setQuestion] = useState<{ text: string; ids: string[] }>();
  const [resetAsk, setResetAsk] = useState<{ text: string; ids: string[] }>();
  const labelOf = accountLabels(accounts);
  const rows = filterTransactions(transactions ?? [], filters);
  const days = groupByDay(rows);
  // In the order shown, so a Shift-click range runs down the screen.
  const rowIds = days.flatMap((group) => group.rows.map((tx) => tx.id));
  // Opens a transaction's dialog, once the name map is in and nothing runs; the selection stays as it was.
  const canOpen = data.nameMap !== undefined && data.busy === undefined;
  const open = (id: string) => {
    if (canOpen) {
      data.openTransaction(id);
    }
  };
  const { selecting, rowProps } = useRowSelection(rowIds, selected, data.setSelected);
  // The phone's Back leaves selection mode, and closes the transaction's dialog, before the tab.
  useBackToClose(selecting, () => data.setSelected(new Set()));
  useBackToClose(data.openTx !== undefined, data.closeTransaction);
  // The phone cards opened with their arrow: they show the memo, account, source and Edit.
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (!next.delete(id)) {
        next.add(id);
      }
      return next;
    });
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

  const openTx = data.openTx;
  const rowsOf = (ids: string[]) => selectedRows(all ?? [], new Set(ids));
  const categorize = (ids: string[]) => {
    const asked = resetManualQuestion(rowsOf(ids), m);
    if (asked) {
      setQuestion({ text: asked, ids });
    } else {
      void data.categorizeSelected(false, ids);
    }
  };
  const askReset = (ids: string[]) => setResetAsk({ text: resetQuestion(rowsOf(ids), m), ids });

  return (
    <main className="page wide">
      <h1>{m.title}</h1>
      {/* Filters, one card of three lines: the dates; text and category; amount, direction and account. */}
      <section className="filter-card" aria-label={m.filters}>
        <h2 className="filter-title">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
          </svg>
          {m.filters}
        </h2>
        <DateRangeFilter range={range} onChange={setRange} />
        <div className="filter-line">
          <label className="field">
            {m.description}
            <input dir="auto" value={filters.text} placeholder={m.contains} onChange={(event) => setFilter({ text: event.target.value })} />
          </label>
          <label className="field">
            {m.category}
            <select
              value={filters.category}
              onChange={(event) => setFilter({ category: event.target.value as TransactionFilters['category'], subCategory: '' })}
            >
              <option value="">{t.common.all}</option>
              <option value={NEEDS_CATEGORY}>{m.needsCategory}</option>
              <option value={NOT_CATEGORIZED}>{m.notCategorized}</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {m.subCategory}
            <select
              value={filters.subCategory}
              disabled={!categories.some((category) => category.id === filters.category)}
              title={m.pickCategoryFirst}
              onChange={(event) => setFilter({ subCategory: event.target.value })}
            >
              <option value="">{t.common.all}</option>
              <option value={NO_SUB_CATEGORY}>{m.noSubCategory}</option>
              {subCategoriesOf(categories, filters.category).map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="filter-line">
          <label className="field">
            {m.amountFrom}
            <input
              className="amount-input"
              inputMode="decimal"
              value={filters.minAmount}
              placeholder={m.any}
              title={m.amountHint}
              onChange={(event) => setFilter({ minAmount: event.target.value })}
            />
          </label>
          <label className="field">
            {m.amountTo}
            <input
              className="amount-input"
              inputMode="decimal"
              value={filters.maxAmount}
              placeholder={m.any}
              title={m.amountHint}
              onChange={(event) => setFilter({ maxAmount: event.target.value })}
            />
          </label>
          <label className="field">
            {m.direction}
            <select value={filters.direction} onChange={(event) => setFilter({ direction: event.target.value as TransactionFilters['direction'] })}>
              <option value="">{t.common.all}</option>
              <option value="credit">{m.moneyIn}</option>
              <option value="debit">{m.moneyOut}</option>
            </select>
          </label>
          <label className="field">
            {m.account}
            <select value={filters.accountId} onChange={(event) => setFilter({ accountId: event.target.value })}>
              <option value="">{t.common.all}</option>
              {sortAccounts(accounts).map((account) => (
                <option key={account.id} value={account.id}>
                  {accountLabel(account)}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      {isAdmin && (
        <SelectionActions
          rows={selectedRows(all ?? [], selected)}
          shownCount={rows.length}
          busy={busy}
          onApply={(edit) => void data.applyToSelection(edit)}
          onCategorize={() => categorize([...selected])}
          onReset={() => askReset([...selected])}
          onSelectAll={() => data.select(rowIds, true)}
          onClear={() => data.select([...selected], false)}
        />
      )}
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}

      {transactions === undefined ? (
        <p className="muted">{t.common.loading}</p>
      ) : (
        <>
          <TotalsLine transactions={rows} categories={categories} />
          <table className="table tx-table">
            <thead>
              <tr>
                <th>{m.description}</th>
                <th className="amount">{m.amount}</th>
                <th>{m.account}</th>
                <th>{m.category}</th>
                <th>{m.by}</th>
              </tr>
            </thead>
            <tbody>
              {days.map(({ day, rows: dayRows }) => (
                <Fragment key={day}>
                  <tr className="tx-day">
                    <th colSpan={5} scope="colgroup">
                      {dayHeading(day, language)}
                    </th>
                  </tr>
                  {dayRows.map((tx) => {
                    const shown = tx.classification;
                    const source = sourceLabel(shown);
                    return (
                      <tr
                        key={tx.id}
                        className={
                          [needsCategory(tx) && 'needs-category', isAdmin && 'selectable', selected.has(tx.id) && 'selected', expanded.has(tx.id) && 'expanded']
                            .filter(Boolean)
                            .join(' ') || undefined
                        }
                        {...(isAdmin
                          ? {
                              ...rowProps(tx.id),
                              // Its two clicks leave the selection changed; the row ends selected, alone.
                              onDoubleClick: (event: MouseEvent) => !(event.target as HTMLElement).closest('select, button, a, input') && open(tx.id)
                            }
                          : {})}
                      >
                        <td className="tx-desc" dir="auto">
                          {tx.description}
                          {tx.memo && <div className="muted small tx-memo">{tx.memo}</div>}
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
                            <span className="muted">{shown ? m.needsCategory : '—'}</span>
                          )}
                        </td>
                        <td className="tx-by">
                          {source && (
                            <span className="badge" title={m.sourceHints[source]}>
                              {m.sources[source]}
                            </span>
                          )}
                        </td>
                        <td className="tx-toggle">
                          <button
                            type="button"
                            className="link"
                            aria-expanded={expanded.has(tx.id)}
                            aria-label={expanded.has(tx.id) ? m.hideDetails : m.showDetails}
                            title={expanded.has(tx.id) ? m.hideDetails : m.showDetails}
                            onClick={() => toggle(tx.id)}
                          >
                            <svg className="chevron" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="m6 9 6 6 6-6" />
                            </svg>
                          </button>
                        </td>
                        {isAdmin && (
                          <td className="tx-more">
                            <button type="button" className="link" disabled={!canOpen} onClick={() => open(tx.id)}>
                              {m.edit}
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </Fragment>
              ))}
            </tbody>
          </table>
        </>
      )}
      <p className="muted">
        {m.shown(rows.length, transactions?.length ?? 0)}
        {isAdmin && m.selectedSuffix(selected.size)}
      </p>

      {openTx && data.nameMap && (
        <TransactionDialog
          key={openTx.id}
          tx={openTx}
          line={ruleLines([openTx], all ?? [], data.nameMap)[0]}
          all={all ?? []}
          categories={categories}
          accountLabel={labelOf(openTx.accountId)}
          onCancel={data.closeTransaction}
          onSave={(save) => void data.saveTransaction(save)}
          onCategorize={() => {
            data.closeTransaction();
            categorize([openTx.id]);
          }}
          onReset={() => {
            data.closeTransaction();
            askReset([openTx.id]);
          }}
        />
      )}
      {resetAsk && (
        <ConfirmDialog
          question={resetAsk.text}
          confirmLabel={m.reset}
          onCancel={() => setResetAsk(undefined)}
          onConfirm={() => {
            setResetAsk(undefined);
            void data.resetCategory(resetAsk.ids);
          }}
        />
      )}
      {question && (
        <ResetManualDialog
          question={question.text}
          onCancel={() => setQuestion(undefined)}
          onChoose={(resetManual) => {
            setQuestion(undefined);
            void data.categorizeSelected(resetManual, question.ids);
          }}
        />
      )}
    </main>
  );
}
