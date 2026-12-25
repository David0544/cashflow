import { useState } from 'react';
import {
  FALLBACK_CATEGORY,
  MAX_CATEGORY_DESCRIPTION,
  MAX_CATEGORY_LABEL,
  MAX_SUB_CATEGORY_LABEL,
  type Category,
  type EditCategoriesRequest
} from '../../../../functions/src/categorization/api.js';
import { categoryRemovalBlocker, descriptionHint, type CategoryRow } from '../../transactions/categories-view.js';
import { useLanguage } from '../../i18n/LanguageProvider.js';
import { labelIn } from '../../i18n/language.js';
import { ExcludeFromTotalsField } from './ExcludeFromTotalsField.js';
import { HebrewNameField } from './HebrewNameField.js';

interface Props {
  category: CategoryRow;
  onEdit: (request: EditCategoriesRequest) => void;
  onClose: () => void;
}

/**
 * Edit a category (ADR-016): its name, description and whether it is left out of totals
 * (ADR-020), saved together, and adding a
 * sub-category. The id never changes, so no rule or transaction does. Remove is offered
 * once nothing uses it (ADR-019). A click outside closes it.
 */
export function CategoryDialog({ category, onEdit, onClose }: Props) {
  const { language, t } = useLanguage();
  const m = t.categorization;
  const name = labelIn(category, language);
  const [label, setLabel] = useState(category.label);
  const [labelHe, setLabelHe] = useState(category.labelHe);
  const [description, setDescription] = useState(category.description);
  const [excludeFromTotals, setExcludeFromTotals] = useState(category.excludeFromTotals);
  const [newSub, setNewSub] = useState('');
  const [newSubHe, setNewSubHe] = useState('');
  const id: Category = category.id;
  const removalBlocker = categoryRemovalBlocker(category, m);
  const changed =
    label.trim() !== category.label || labelHe.trim() !== category.labelHe || description.trim() !== category.description || excludeFromTotals !== category.excludeFromTotals;
  const act = (request: EditCategoriesRequest) => {
    onEdit(request);
    onClose();
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={m.editTitle(name)} onClick={(event) => event.stopPropagation()}>
        <h2>{m.editTitle(name)}</h2>
        <label className="field">
          {m.englishName}
          <input value={label} maxLength={MAX_CATEGORY_LABEL} onChange={(event) => setLabel(event.target.value)} />
        </label>
        <HebrewNameField value={labelHe} maxLength={MAX_CATEGORY_LABEL} onChange={setLabelHe} />
        <label className="field">
          {m.description} <span className="muted">{descriptionHint(excludeFromTotals, m)}</span>
          <textarea rows={3} value={description} maxLength={MAX_CATEGORY_DESCRIPTION} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <ExcludeFromTotalsField checked={excludeFromTotals} disabled={id === FALLBACK_CATEGORY} onChange={setExcludeFromTotals} />
        <div className="actions">
          <button
            disabled={!changed || !label.trim() || !description.trim()}
            onClick={() => act({ action: 'updateCategory', category: id, label, labelHe, description, excludeFromTotals })}
          >
            {m.save}
          </button>
        </div>

        <h3>{m.addSubCategory}</h3>
        <form
          className="form-row"
          onSubmit={(event) => {
            event.preventDefault();
            act({ action: 'addSubCategory', category: id, label: newSub, labelHe: newSubHe });
          }}
        >
          <label className="field">
            {m.englishName}
            <input value={newSub} maxLength={MAX_SUB_CATEGORY_LABEL} placeholder={m.subPlaceholder} onChange={(event) => setNewSub(event.target.value)} />
          </label>
          <HebrewNameField value={newSubHe} maxLength={MAX_SUB_CATEGORY_LABEL} onChange={setNewSubHe} />
          <button type="submit" disabled={!newSub.trim()}>
            {m.add}
          </button>
        </form>

        <div className="actions">
          <button
            disabled={removalBlocker !== undefined}
            title={removalBlocker ?? m.removeHint(name)}
            onClick={() => window.confirm(m.removeConfirm(name)) && act({ action: 'removeCategory', category: id })}
          >
            {m.removeCategory}
          </button>
          <button onClick={onClose}>{m.close}</button>
        </div>
        {removalBlocker && <p className="muted small">{removalBlocker}</p>}
      </div>
    </div>
  );
}
