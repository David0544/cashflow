import { useState } from 'react';
import { MAX_CATEGORY_DESCRIPTION, MAX_CATEGORY_LABEL, type EditCategoriesRequest } from '../../../../functions/src/categorization/api.js';
import { descriptionHint } from '../../transactions/categories-view.js';
import { ExcludeFromTotalsField } from './ExcludeFromTotalsField.js';
import { HebrewNameField } from './HebrewNameField.js';

interface Props {
  onEdit: (request: EditCategoriesRequest) => void;
  onClose: () => void;
}

/**
 * Add a category to the end of the list (ADR-019). The server makes its id from the name;
 * the AI picks it from the next run on, by its description, unless it is left out of
 * totals (ADR-020). A click outside closes it.
 */
export function NewCategoryDialog({ onEdit, onClose }: Props) {
  const [label, setLabel] = useState('');
  const [labelHe, setLabelHe] = useState('');
  const [description, setDescription] = useState('');
  const [excludeFromTotals, setExcludeFromTotals] = useState(false);

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Add a category"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          onEdit({ action: 'addCategory', label, labelHe, description, excludeFromTotals });
          onClose();
        }}
      >
        <h2>Add a category</h2>
        <label className="field">
          Name
          <input value={label} maxLength={MAX_CATEGORY_LABEL} placeholder="e.g. Pets" autoFocus onChange={(event) => setLabel(event.target.value)} />
        </label>
        <HebrewNameField value={labelHe} maxLength={MAX_CATEGORY_LABEL} onChange={setLabelHe} />
        <label className="field">
          Description <span className="muted">{descriptionHint(excludeFromTotals)}</span>
          <textarea
            rows={3}
            value={description}
            maxLength={MAX_CATEGORY_DESCRIPTION}
            placeholder="e.g. pet food, vets, pet shops"
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
        <ExcludeFromTotalsField checked={excludeFromTotals} onChange={setExcludeFromTotals} />
        <div className="actions">
          <button type="submit" disabled={!label.trim() || !description.trim()}>
            Add
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
