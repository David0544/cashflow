import { useState } from 'react';
import type { Category } from '../../transactions/transactions-view.js';
import type { SelectionAction } from '../../transactions/useTransactions.js';
import { CategorySelect } from './CategorySelect.js';

interface Props {
  selectedCount: number;
  shownCount: number;
  /** The action now running; every action waits for it. */
  busy?: SelectionAction;
  onSetCategory: (category: Category) => void;
  onCategorize: () => void;
  onReset: () => void;
  onEditRules: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}

/**
 * The Transactions tab's actions on the selected rows (admins only): set them to one
 * category manually, categorize them from the name map, edit their names' rules, or reset
 * them to not categorized;
 * then selecting all shown rows or clearing the selection. New actions on the selection go here.
 */
export function SelectionActions({ selectedCount, shownCount, busy, onSetCategory, onCategorize, onReset, onEditRules, onSelectAll, onClear }: Props) {
  const [category, setCategory] = useState<Category>();
  const blocked = selectedCount === 0 || busy !== undefined;

  return (
    <div className="selection-actions">
      <strong>{selectedCount} selected</strong>
      <span className="action-group">
        <CategorySelect value={category} placeholder="Set category…" disabled={busy !== undefined} onChange={setCategory} />
        <button
          disabled={blocked || !category}
          title="Set the selected rows to this category manually; categorizing skips them unless reset"
          onClick={() => category && onSetCategory(category)}
        >
          {busy === 'setCategory' ? 'Setting…' : 'Apply'}
        </button>
      </span>
      <button disabled={blocked} title="Categorize the selected rows as if new, from the name map; names not in it go to the AI" onClick={onCategorize}>
        {busy === 'categorize' ? 'Categorizing…' : 'Categorize'}
      </button>
      <button disabled={blocked} title="Edit the name map's rules for the selected rows' names" onClick={onEditRules}>
        {busy === 'editRules' ? 'Saving rules…' : 'Edit rules'}
      </button>
      <button disabled={blocked} title="Remove the selected rows' categories, as if never categorized" onClick={onReset}>
        {busy === 'reset' ? 'Resetting…' : 'Reset'}
      </button>
      <span className="action-group">
        <button disabled={shownCount === 0} title="Select every row shown" onClick={onSelectAll}>
          Select all
        </button>
        <button disabled={selectedCount === 0} title="Clear the selection, including rows not shown now" onClick={onClear}>
          Clear
        </button>
      </span>
    </div>
  );
}
