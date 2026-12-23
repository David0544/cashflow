import { useState } from 'react';
import { MAX_CATEGORY_DESCRIPTION, MAX_CATEGORY_LABEL, type EditCategoriesRequest } from '../../../../functions/src/categorization/api.js';

interface Props {
  onEdit: (request: EditCategoriesRequest) => void;
  onClose: () => void;
}

/**
 * Add a category to the end of the list (ADR-019). The server makes its id from the name;
 * the AI picks it from the next run on, by its description. A click outside closes it.
 */
export function NewCategoryDialog({ onEdit, onClose }: Props) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');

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
          onEdit({ action: 'addCategory', label, description });
          onClose();
        }}
      >
        <h2>Add a category</h2>
        <label className="field">
          Name
          <input value={label} maxLength={MAX_CATEGORY_LABEL} placeholder="e.g. Pets" autoFocus onChange={(event) => setLabel(event.target.value)} />
        </label>
        <label className="field">
          Description <span className="muted">(the AI reads it to decide what belongs here)</span>
          <textarea
            rows={3}
            value={description}
            maxLength={MAX_CATEGORY_DESCRIPTION}
            placeholder="e.g. pet food, vets, pet shops"
            onChange={(event) => setDescription(event.target.value)}
          />
        </label>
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
