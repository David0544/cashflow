import { useState, type ReactNode } from 'react';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import { MAX_NOTE } from '../../../../functions/src/notes/api.js';
import { categoryLabel, formatAmount, formatDay, type HomeTransaction } from '../../home/home-view.js';
import { subCategoriesOf, subCategoryLabel } from '../../transactions/categories-view.js';
import { countWrites, editsFrom, initialDraft, type RuleDraft, type RuleEdit, type RuleLine } from '../../transactions/rules-view.js';
import { formChanges, initialForm, showsOriginal, sourceLabel, type FormChanges, type TransactionForm } from '../../transactions/transaction-edit.js';
import { CategorySelect } from './CategorySelect.js';
import { RuleSection, ruleProblem } from './RuleSection.js';

interface Props {
  tx: HomeTransaction;
  /** The rule of the transaction's name; undefined when it has no name (an empty description). */
  line: RuleLine | undefined;
  /** Every transaction, to count what the rule would write. */
  all: readonly HomeTransaction[];
  categories: readonly CategoryDef[];
  accountLabel: string;
  onSave: (save: { ruleEdits: RuleEdit[]; changes: FormChanges }) => void;
  onCancel: () => void;
}

function Detail({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="muted">{label}</dt>
      <dd dir="auto">{children}</dd>
    </>
  );
}

/**
 * One transaction (admins): its details, read-only; its note; its own category, set by
 * hand; and its name's rule (RuleSection). Save writes only what changed: the rule first,
 * then the category (so a category set here wins over the rule on this transaction), then
 * the note. A click outside cancels.
 */
export function TransactionDialog({ tx, line, all, categories, accountLabel, onSave, onCancel }: Props) {
  const [form, setForm] = useState<TransactionForm>(() => initialForm(tx));
  const [draft, setDraft] = useState<RuleDraft>(() => initialDraft(line?.entry));
  const ruleEdits = line ? editsFrom([line], new Map([[line.name, draft]])) : [];
  const ruleWrites = countWrites(all, ruleEdits, new Set([tx.id]));
  const changes = formChanges(tx, form);
  const changed = ruleEdits.length > 0 || Object.keys(changes).length > 0;
  const blocked = line !== undefined && ruleProblem(line, draft) !== undefined;
  const shown = tx.classification;
  const source = sourceLabel(shown);
  const setField = (change: Partial<TransactionForm>) => setForm((current) => ({ ...current, ...change }));

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label="Transaction" onClick={(event) => event.stopPropagation()}>
        <h2 dir="auto">{tx.description || 'Transaction'}</h2>

        <dl className="details">
          <Detail label="Date">{formatDay(tx.date)}</Detail>
          {tx.processedDate && <Detail label="Charge date">{formatDay(tx.processedDate)}</Detail>}
          <Detail label="Amount">{formatAmount(tx.signedAmount, tx.chargedCurrency)}</Detail>
          {showsOriginal(tx) && <Detail label="Original amount">{formatAmount(tx.originalAmount, tx.originalCurrency)}</Detail>}
          <Detail label="Account">{accountLabel}</Detail>
          {tx.memo && <Detail label="Memo">{tx.memo}</Detail>}
          <Detail label="Status">{tx.status === 'pending' ? 'Pending (amount may change)' : 'Completed'}</Detail>
          {tx.type && <Detail label="Type">{tx.type}</Detail>}
          <Detail label="Category">
            {shown?.category ? (
              <>
                {categoryLabel(shown.category, categories)}
                {shown.subCategory && <span className="muted"> · {subCategoryLabel(categories, shown.category, shown.subCategory)}</span>}
              </>
            ) : (
              <span className="muted">{shown ? 'Needs category' : 'Not categorized'}</span>
            )}
            {source && <span className="badge">{source}</span>}
          </Detail>
        </dl>

        <h3>Note</h3>
        <label className="field">
          <span className="muted">For this transaction only; leave empty for none.</span>
          <textarea dir="auto" rows={3} value={form.note} maxLength={MAX_NOTE} onChange={(event) => setField({ note: event.target.value })} />
        </label>

        <h3>Category of this transaction</h3>
        <p className="muted small">Set by hand on this transaction only (shown as Manual); categorizing skips it unless it is reset.</p>
        <div className="form-row">
          <label className="field">
            Category
            <CategorySelect value={form.category || undefined} placeholder="Choose…" onChange={(category) => setField({ category, subCategory: '' })} />
          </label>
          <label className="field">
            Sub-category
            <select value={form.subCategory} disabled={!form.category} onChange={(event) => setField({ subCategory: event.target.value })}>
              <option value="">{form.category ? 'None' : ''}</option>
              {subCategoriesOf(categories, form.category).map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.label}
                </option>
              ))}
              {form.subCategory !== '' && !subCategoriesOf(categories, form.category).some((sub) => sub.id === form.subCategory) && (
                <option value={form.subCategory}>{form.subCategory} (not in list)</option>
              )}
            </select>
          </label>
        </div>

        <h3>Rule for this name</h3>
        {line ? (
          <RuleSection line={line} draft={draft} onChange={setDraft} categories={categories} />
        ) : (
          <p className="muted">This transaction has no description, so it has no rule.</p>
        )}

        <div className="actions">
          <button disabled={!changed || blocked} onClick={() => onSave({ ruleEdits, changes })}>
            Save{ruleEdits.length > 0 && ` (rule: ${ruleWrites} ${ruleWrites === 1 ? 'transaction' : 'transactions'})`}
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
