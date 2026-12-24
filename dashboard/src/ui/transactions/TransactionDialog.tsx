import { useState, type ReactNode } from 'react';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import { MAX_NOTE } from '../../../../functions/src/notes/api.js';
import { categoryLabel, formatAmount, formatDay, type HomeTransaction } from '../../home/home-view.js';
import { subCategoriesOf, subCategoryLabel } from '../../transactions/categories-view.js';
import { countWrites, editsFrom, initialDraft, type RuleDraft, type RuleEdit, type RuleLine } from '../../transactions/rules-view.js';
import { formChanges, initialForm, showsOriginal, sourceLabel, type FormChanges, type TransactionForm } from '../../transactions/transaction-edit.js';
import { useT } from '../../i18n/LanguageProvider.js';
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
  const t = useT();
  const m = t.transactions;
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
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label={m.transaction} onClick={(event) => event.stopPropagation()}>
        <h2 dir="auto">{tx.description || m.transaction}</h2>

        <dl className="details">
          <Detail label={m.date}>{formatDay(tx.date)}</Detail>
          {tx.processedDate && <Detail label={m.chargeDate}>{formatDay(tx.processedDate)}</Detail>}
          <Detail label={m.amount}>{formatAmount(tx.signedAmount, tx.chargedCurrency)}</Detail>
          {showsOriginal(tx) && <Detail label={m.originalAmount}>{formatAmount(tx.originalAmount, tx.originalCurrency)}</Detail>}
          <Detail label={m.account}>{accountLabel}</Detail>
          {tx.memo && <Detail label={m.memo}>{tx.memo}</Detail>}
          <Detail label={m.status}>{tx.status === 'pending' ? m.pending : m.completed}</Detail>
          {tx.type && <Detail label={m.type}>{tx.type}</Detail>}
          <Detail label={m.category}>
            {shown?.category ? (
              <>
                {categoryLabel(shown.category, categories, t.common.uncategorized)}
                {shown.subCategory && <span className="muted"> · {subCategoryLabel(categories, shown.category, shown.subCategory)}</span>}
              </>
            ) : (
              <span className="muted">{shown ? m.needsCategory : m.notCategorized}</span>
            )}
            {source && <span className="badge">{m.sources[source]}</span>}
          </Detail>
        </dl>

        <h3>{m.note}</h3>
        <label className="field">
          <span className="muted">{m.noteHint}</span>
          <textarea dir="auto" rows={3} value={form.note} maxLength={MAX_NOTE} onChange={(event) => setField({ note: event.target.value })} />
        </label>

        <h3>{m.ownCategory}</h3>
        <p className="muted small">{m.ownCategoryHint}</p>
        <div className="form-row">
          <label className="field">
            {m.category}
            <CategorySelect value={form.category || undefined} placeholder={m.choose} onChange={(category) => setField({ category, subCategory: '' })} />
          </label>
          <label className="field">
            {m.subCategory}
            <select value={form.subCategory} disabled={!form.category} onChange={(event) => setField({ subCategory: event.target.value })}>
              <option value="">{form.category ? t.common.none : ''}</option>
              {subCategoriesOf(categories, form.category).map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.label}
                </option>
              ))}
              {form.subCategory !== '' && !subCategoriesOf(categories, form.category).some((sub) => sub.id === form.subCategory) && (
                <option value={form.subCategory}>{t.common.notInList(form.subCategory)}</option>
              )}
            </select>
          </label>
        </div>

        <h3>{m.ruleForName}</h3>
        {line ? (
          <RuleSection line={line} draft={draft} onChange={setDraft} categories={categories} />
        ) : (
          <p className="muted">{m.noRule}</p>
        )}

        <div className="actions">
          <button disabled={!changed || blocked} onClick={() => onSave({ ruleEdits, changes })}>
            {ruleEdits.length > 0 ? m.saveWithRule(ruleWrites) : m.save}
          </button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </div>
      </div>
    </div>
  );
}
