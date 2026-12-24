import { useState } from 'react';
import { useT } from '../../i18n/LanguageProvider.js';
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
  onSelectAll: () => void;
  onClear: () => void;
}

/**
 * The Transactions tab's actions on the selected rows (admins only): set them to one
 * category (and a sub-category from its list) manually, categorize them from the name map, or
 * reset them to not categorized (one transaction's note and rule are edited in its dialog);
 * then selecting all shown rows or clearing the selection. New actions on the selection go here.
 */
export function SelectionActions({ selectedCount, shownCount, busy, onSetCategory, onCategorize, onReset, onSelectAll, onClear }: Props) {
  const [category, setCategory] = useState<Category>();
  const [subCategory, setSubCategory] = useState('');
  const { categories } = useCategoryList();
  const m = useT().transactions;
  const blocked = selectedCount === 0 || busy !== undefined;

  return (
    <div className="selection-actions">
      <strong>{m.selected(selectedCount)}</strong>
      <span className="action-group category-pick">
        <CategorySelect
          value={category}
          placeholder={m.setCategoryPick}
          disabled={busy !== undefined}
          onChange={(next) => {
            setCategory(next);
            setSubCategory('');
          }}
        />
        <select
          value={subCategory}
          disabled={!category || busy !== undefined}
          title={m.subCategoryHint}
          onChange={(event) => setSubCategory(event.target.value)}
        >
          <option value="">{category ? m.noSubCategory : m.subCategoryPick}</option>
          {category &&
            subCategoriesOf(categories, category).map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.label}
              </option>
            ))}
        </select>
        <button
          disabled={blocked || !category}
          title={m.applyHint}
          onClick={() => category && onSetCategory(category, subCategory || null)}
        >
          {busy === 'setCategory' ? m.applying : m.apply}
        </button>
      </span>
      <button disabled={blocked} title={m.categorizeHint} onClick={onCategorize}>
        {busy === 'categorize' ? m.categorizing : m.categorize}
      </button>
      <button disabled={blocked} title={m.resetHint} onClick={onReset}>
        {busy === 'reset' ? m.resetting : m.reset}
      </button>
      <span className="action-group">
        <button disabled={shownCount === 0} title={m.selectAllHint} onClick={onSelectAll}>
          {m.selectAll}
        </button>
        <button disabled={selectedCount === 0} title={m.clearHint} onClick={onClear}>
          {m.clear}
        </button>
      </span>
    </div>
  );
}
