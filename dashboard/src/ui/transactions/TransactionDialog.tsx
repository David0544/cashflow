import { useState, type ReactNode } from 'react';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import { amountTone, formatAmount, formatDay, type HomeTransaction } from '../../home/home-view.js';
import { subCategoriesOf } from '../../transactions/categories-view.js';
import { countWrites, editsFrom, initialDraft, type RuleDraft, type RuleEdit, type RuleLine } from '../../transactions/rules-view.js';
import { formChanges, initialForm, showsOriginal, sourceLabel, typeLabel, type FormChanges, type TransactionForm } from '../../transactions/transaction-edit.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { toneClass } from '../toneClass.js';
import { CategorizeResetActions } from './CategorizeResetActions.js';
import { CategorySelect } from './CategorySelect.js';
import { DialogSection, EditDialog } from './EditDialog.js';
import { NoteField } from './NoteField.js';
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
  /** Categorize and Reset of this transaction (it is selected alone); they close the dialog. */
  onCategorize: () => void;
  onReset: () => void;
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
 * One transaction (admins), in the edit window's frame (EditDialog): its amount, date and account,
 * and its note under them (NoteField); its other details, read-only (the category only once,
 * in its fields, with where it came from beside their title); its own category, set by hand, with Categorize and
 * Reset under it; and its name's rule (RuleSection). Save writes only what changed: the rule first,
 * then the category (so a category set here wins over the rule on this transaction), then
 * the note. Categorize and Reset act at once, so they wait while there are unsaved changes.
 */
export function TransactionDialog({ tx, line, all, categories, accountLabel, onSave, onCategorize, onReset, onCancel }: Props) {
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
  const type = typeLabel(tx.type, m);
  const setField = (change: Partial<TransactionForm>) => setForm((current) => ({ ...current, ...change }));

  return (
    <EditDialog
      title={tx.description || m.transaction}
      onCancel={onCancel}
      summary={
        <>
          <div className="tx-summary">
            <strong className={`tx-summary-amount ltr ${toneClass(amountTone(tx.signedAmount))}`}>{formatAmount(tx.signedAmount, tx.chargedCurrency)}</strong>
            <span className="muted">
              <span className="ltr">{formatDay(tx.date)}</span> · {accountLabel}
            </span>
          </div>
          <NoteField value={form.note} onChange={(note) => setField({ note })} />
        </>
      }
      footer={
        <>
          <button className="primary" disabled={!changed || blocked} onClick={() => onSave({ ruleEdits, changes })}>
            {ruleEdits.length > 0 ? m.saveWithRule(ruleWrites) : m.save}
          </button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </>
      }
    >
      <DialogSection title={m.details}>
        <dl className="details">
          {tx.processedDate && <Detail label={m.chargeDate}>{formatDay(tx.processedDate)}</Detail>}
          {showsOriginal(tx) && <Detail label={m.originalAmount}>{formatAmount(tx.originalAmount, tx.originalCurrency)}</Detail>}
          {tx.memo && <Detail label={m.memo}>{tx.memo}</Detail>}
          <Detail label={m.status}>{tx.status === 'pending' ? m.pending : m.completed}</Detail>
          {type && <Detail label={m.type}>{type}</Detail>}
        </dl>
      </DialogSection>

      <DialogSection
        title={m.ownCategory}
        aside={
          source ? (
            <span className="badge" title={m.sourceHints[source]}>
              {m.sources[source]}
            </span>
          ) : (
            <span className="badge">{shown ? m.needsCategory : m.notCategorized}</span>
          )
        }
      >
        <p className="muted small">{m.ownCategoryHint}</p>
        <div className="field-pair">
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
        <CategorizeResetActions onCategorize={onCategorize} onReset={onReset} disabled={changed} note={changed ? m.saveFirst : undefined} />
      </DialogSection>

      <DialogSection title={m.ruleForName}>
        {line ? <RuleSection line={line} draft={draft} onChange={setDraft} categories={categories} /> : <p className="muted">{m.noRule}</p>}
      </DialogSection>
    </EditDialog>
  );
}
