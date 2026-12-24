import { useState } from 'react';
import { subCategoriesOf } from '../../transactions/categories-view.js';
import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import type { Category } from '../../transactions/transactions-view.js';
import type { SelectionAction } from '../../transactions/useTransactions.js';
import { CategorySelect } from './CategorySelect.js';

interface Props {
  selectedCount: number;
  shownCount: number;
  /** The action now running; every action waits for it. */
  busy?: SelectionAction;
  /** `subCategory`: a listed one of the category, or null for none. */
  onSetCategory: (category: Category, subCategory: string | null) => void;
  onCategorize: () => void;
  onReset: () => void;
  onEditRules: () => void;
  onNote: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}

/**
 * The Transactions tab's actions on the selected rows (admins only): set them to one
 * category (and a sub-category from its list) manually, categorize them from the name map, edit their names' rules, reset
 * them to not categorized, or write a note on them;
 * then selecting all shown rows or clearing the selection. New actions on the selection go here.
 */
export function SelectionActions({ selectedCount, shownCount, busy, onSetCategory, onCategorize, onReset, onEditRules, onNote, onSelectAll, onClear }: Props) {
  const [category, setCategory] = useState<Category>();
  const [subCategory, setSubCategory] = useState('');
  const { categories } = useCategoryList();
  const blocked = selectedCount === 0 || busy !== undefined;

  return (
    <div className="selection-actions">
      <strong>{selectedCount} selected</strong>
      <span className="action-group">
        <CategorySelect
          value={category}
          placeholder="Set category…"
          disabled={busy !== undefined}
          onChange={(next) => {
            setCategory(next);
            setSubCategory('');
          }}
        />
        <select
          value={subCategory}
          disabled={!category || busy !== undefined}
          title="The sub-category to set with the category"
          onChange={(event) => setSubCategory(event.target.value)}
        >
          <option value="">{category ? 'No sub-category' : 'Sub-category…'}</option>
          {category &&
            subCategoriesOf(categories, category).map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.label}
              </option>
            ))}
        </select>
        <button
          disabled={blocked || !category}
          title="Set the selected rows to this category and sub-category manually; categorizing skips them unless reset"
          onClick={() => category && onSetCategory(category, subCategory || null)}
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
      <button disabled={blocked} title="Write, change or remove a note on the selected rows" onClick={onNote}>
        {busy === 'note' ? 'Saving note…' : 'Note…'}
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
