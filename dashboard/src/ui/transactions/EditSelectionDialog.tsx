import { useState } from 'react';
import { useT } from '../../i18n/LanguageProvider.js';
import { subCategoriesOf } from '../../transactions/categories-view.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import type { HomeTransaction } from '../../home/home-view.js';
import { notesToReplace, selectionEdit, withNotes, type Category, type SelectionEdit } from '../../transactions/transactions-view.js';
import { CategorizeResetActions } from './CategorizeResetActions.js';
import { CategorySelect } from './CategorySelect.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { DialogSection, EditDialog } from './EditDialog.js';
import { SelectionNoteField } from './SelectionNoteField.js';

interface Props {
  /** The selected transactions. */
  rows: readonly HomeTransaction[];
  onApply: (edit: SelectionEdit) => void;
  onCategorize: () => void;
  onReset: () => void;
  onCancel: () => void;
}

/**
 * The actions on the selected transactions, laid out as the one transaction's window: a note for
 * all of them (or removing theirs), and one category (and a sub-category from its list) set by hand, both applied from
 * the footer, asking first when the note would replace others; or, under the category,
 * categorize them from the name map, or reset them to not categorized.
 */
export function EditSelectionDialog({ rows, onApply, onCategorize, onReset, onCancel }: Props) {
  const [category, setCategory] = useState<Category>();
  const [subCategory, setSubCategory] = useState('');
  const [note, setNote] = useState('');
  const [removingNotes, setRemovingNotes] = useState(false);
  // Apply's question while it is open: how many notes the new one replaces.
  const [replacing, setReplacing] = useState<number>();
  const { categories } = useCategoryList();
  const t = useT();
  const m = t.transactions;
  const edit = selectionEdit(category, subCategory, note, removingNotes);
  const apply = () => {
    const replaced = edit?.note ? notesToReplace(rows, edit.note) : 0;
    if (replaced > 0) {
      setReplacing(replaced);
    } else if (edit) {
      onApply(edit);
    }
  };

  return (
    <EditDialog
      title={m.editSelected(rows.length)}
      summary={
        <SelectionNoteField
          withNote={withNotes(rows).length}
          selected={rows.length}
          value={note}
          onChange={setNote}
          removing={removingNotes}
          onRemovingChange={setRemovingNotes}
        />
      }
      onCancel={onCancel}
      footer={
        <>
          <button className="primary" disabled={!edit} onClick={apply}>
            {m.apply}
          </button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </>
      }
    >
      <DialogSection title={m.category}>
        <p className="muted small">{m.applyHint}</p>
        <div className="field-pair">
          <label className="field">
            {m.category}
            <CategorySelect
              value={category}
              placeholder={m.choose}
              onChange={(next) => {
                setCategory(next);
                setSubCategory('');
              }}
            />
          </label>
          <label className="field">
            {m.subCategory}
            <select value={subCategory} disabled={!category} onChange={(event) => setSubCategory(event.target.value)}>
              <option value="">{category ? m.noSubCategory : ''}</option>
              {category &&
                subCategoriesOf(categories, category).map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.label}
                  </option>
                ))}
            </select>
          </label>
        </div>
        <CategorizeResetActions onCategorize={onCategorize} onReset={onReset} />
      </DialogSection>
      {replacing !== undefined && edit && (
        <ConfirmDialog question={m.replaceNotesQuestion(replacing)} confirmLabel={m.replace} onCancel={() => setReplacing(undefined)} onConfirm={() => onApply(edit)} />
      )}
    </EditDialog>
  );
}
