import { useState } from 'react';
import type { Category, EditCategoriesRequest } from '../../../../functions/src/categorization/api.js';
import { plural } from '../../format.js';
import type { CategoryRow, SubCategoryRow } from '../../transactions/categories-view.js';

interface Props {
  category: CategoryRow;
  sub: SubCategoryRow;
  onEdit: (request: EditCategoriesRequest) => void;
  onClose: () => void;
}

// The "Move to" choice for no sub-category; listed ids are never empty.
const NONE = '';

/**
 * A sub-category of the categories table (ADR-016): what uses it, "Move to" another of its
 * category (or none), which re-assigns its rules and transactions, and Remove, offered only
 * once nothing uses it. A click outside closes it.
 */
export function SubCategoryDialog({ category, sub, onEdit, onClose }: Props) {
  const targets = category.subCategories.filter((other) => other.listed && other.id !== sub.id);
  const [target, setTarget] = useState(targets[0]?.id ?? NONE);
  const used = sub.rules > 0 || sub.transactions > 0;
  const id = category.id as Category;
  const act = (request: EditCategoriesRequest) => {
    onEdit(request);
    onClose();
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={`Sub-category ${sub.label}`} onClick={(event) => event.stopPropagation()}>
        <h2>
          {category.label} · {sub.label}
        </h2>
        <p className="muted">
          Used by {plural(sub.rules, 'rule')} and {plural(sub.transactions, 'transaction')}.
          {!sub.listed && ' Not in the list: move its rules and transactions to a listed one.'}
        </p>
        {used && (
          <div className="form-row">
            <label className="field">
              Move to
              <select value={target} onChange={(event) => setTarget(event.target.value)}>
                {targets.map((other) => (
                  <option key={other.id} value={other.id}>
                    {other.label}
                  </option>
                ))}
                <option value={NONE}>No sub-category</option>
              </select>
            </label>
          </div>
        )}
        <div className="actions">
          {used ? (
            <button
              title="Re-assign every rule and transaction of this sub-category"
              onClick={() => act({ action: 'moveSubCategory', category: id, from: sub.id, to: target === NONE ? null : target })}
            >
              Move {plural(sub.rules + sub.transactions, 'item')}
            </button>
          ) : (
            sub.listed && (
              <button title="Remove it from the list" onClick={() => act({ action: 'removeSubCategory', category: id, subCategory: sub.id })}>
                Remove
              </button>
            )
          )}
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
