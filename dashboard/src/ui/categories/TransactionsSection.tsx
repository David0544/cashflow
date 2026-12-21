import { useMemo, useState } from 'react';
import { matchRule } from '../../../../functions/src/categorization/rules.js';
import { isDisagreement } from '../../categories/evaluation.js';
import {
  aiCell,
  CATEGORIES,
  CATEGORY_LABELS,
  compileRules,
  EMPTY_FILTERS,
  filterTransactions,
  SOURCE_LABELS,
  type CategoryRule,
  type TransactionFilters
} from '../../categories/categories-view.js';
import type { useCategoryTransactions } from '../../categories/useCategoryTransactions.js';
import { accountLabel, accountLabels, formatAmount, formatDay, sortAccounts, type HomeTransaction } from '../../home/home-view.js';
import { DateRangeFilter } from '../home/DateRangeFilter.js';
import { CategorySelect } from './CategorySelect.js';

type Props = ReturnType<typeof useCategoryTransactions> & {
  /** The rules in the workbench table, for the Rule column and the disagreement filter. */
  rules: CategoryRule[];
  onAddRule: (tx: HomeTransaction) => void;
};

/**
 * Transactions to categorize: filters, a checkbox per row, the workbench rules' result for
 * rows sent to "Categorize by rules", the AI's answer as a dropdown (a change is stored
 * as a manual category and marked), and the category the dashboard shows.
 */
export function TransactionsSection(props: Props) {
  const { range, setRange, transactions, accounts, selected, previewed, saving, error, select, previewSelected, setManual } = props;
  const { aiProgress, aiMessage, categorizeSelectedWithAi } = props;
  const { rules, onAddRule } = props;
  const [filters, setFilters] = useState<TransactionFilters>(EMPTY_FILTERS);
  const [onlyDisagreements, setOnlyDisagreements] = useState(false);
  const compiled = useMemo(() => compileRules(rules), [rules]);
  const labelOf = accountLabels(accounts);
  const filtered = filterTransactions(transactions ?? [], filters);
  const rows = onlyDisagreements ? filtered.filter((tx) => isDisagreement(tx, compiled)) : filtered;
  const rowIds = rows.map((tx) => tx.id);
  const allChecked = rows.length > 0 && rowIds.every((id) => selected.has(id));
  const checkedHere = rowIds.filter((id) => selected.has(id)).length;
  const setFilter = (change: Partial<TransactionFilters>) => setFilters((current) => ({ ...current, ...change }));

  return (
    <section>
      <div className="section-header">
        <h2>Transactions</h2>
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
            <option value="none">Not categorized</option>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {CATEGORY_LABELS[category]}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Source
          <select value={filters.source} onChange={(event) => setFilter({ source: event.target.value as TransactionFilters['source'] })}>
            <option value="">All</option>
            <option value="manual">Manual</option>
            <option value="rule">Rule</option>
            <option value="ai">AI</option>
            <option value="none">None</option>
          </select>
        </label>
        <label className="checkbox" title="A rule in the table matches and says something other than the manual or AI category">
          <input type="checkbox" checked={onlyDisagreements} onChange={(event) => setOnlyDisagreements(event.target.checked)} />
          Only rule disagreements
        </label>
      </div>

      <div className="actions start">
        <button disabled={checkedHere === 0} onClick={previewSelected}>
          Categorize by rules{checkedHere > 0 && ` (${checkedHere})`}
        </button>
        <button
          disabled={selected.size === 0 || aiProgress !== undefined}
          title="Ask the model for the checked rows' categories (replaces earlier AI answers)"
          onClick={() => void categorizeSelectedWithAi()}
        >
          {aiProgress ? `AI… ${aiProgress.done}/${aiProgress.total}` : `Categorize by AI${selected.size > 0 ? ` (${selected.size})` : ''}`}
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {aiMessage && <p className="muted">{aiMessage}</p>}

      {transactions === undefined ? (
        <p className="muted">Loading…</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>
                <input type="checkbox" checked={allChecked} onChange={(event) => select(rowIds, event.target.checked)} />
              </th>
              <th>Date</th>
              <th>Description</th>
              <th className="amount">Amount</th>
              <th>Account</th>
              <th>Rule</th>
              <th>AI</th>
              <th>Shown</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((tx) => {
              const cell = aiCell(tx);
              const ruleMatch = previewed.has(tx.id) ? matchRule(compiled, tx.description) : undefined;
              return (
                <tr key={tx.id}>
                  <td>
                    <input type="checkbox" checked={selected.has(tx.id)} onChange={(event) => select([tx.id], event.target.checked)} />
                  </td>
                  <td>{formatDay(tx.date)}</td>
                  <td>
                    {/* Only the text follows its own direction; the button stays after it. */}
                    <span dir="auto">{tx.description}</span>{' '}
                    <button className="link" title="Add a rule for this description to the draft" onClick={() => onAddRule(tx)}>
                      + rule
                    </button>
                  </td>
                  <td className="amount">{formatAmount(tx.signedAmount, tx.chargedCurrency)}</td>
                  <td className="muted">{labelOf(tx.accountId)}</td>
                  <td>
                    {ruleMatch === undefined ? '' : ruleMatch === null ? <span className="muted">no rule</span> : CATEGORY_LABELS[ruleMatch.category]}
                  </td>
                  <td>
                    <CategorySelect
                      value={cell.value}
                      aiCategory={cell.aiCategory}
                      allowEmpty={cell.aiCategory === undefined}
                      disabled={saving.has(tx.id)}
                      className={cell.changed ? 'manual' : undefined}
                      title={cell.changed ? `Changed by hand; AI said: ${cell.aiCategory ? CATEGORY_LABELS[cell.aiCategory] : 'nothing yet'}` : undefined}
                      onChange={(category) => void setManual(tx.id, category)}
                    />
                    {cell.changed && <span title="Changed by hand"> ✎</span>}
                  </td>
                  <td>
                    {tx.classification ? (
                      <>
                        {CATEGORY_LABELS[tx.classification.category]}{' '}
                        <span className="badge">{SOURCE_LABELS[tx.classification.source]}</span>
                      </>
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <p className="muted">
        {rows.length} of {transactions?.length ?? 0} transactions shown · {selected.size} selected
      </p>
    </section>
  );
}
