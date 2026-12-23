import { useCategoryList } from '../../transactions/CategoriesProvider.js';
import type { Category } from '../../transactions/transactions-view.js';

interface Props {
  value: Category | null | undefined;
  onChange: (category: Category) => void;
  disabled?: boolean;
  /** Shown while there is no category; not choosable back. */
  placeholder?: string;
}

/** A dropdown of the categories, in the list's order and with its labels. */
export function CategorySelect({ value, onChange, disabled, placeholder = '—' }: Props) {
  const { categories } = useCategoryList();
  return (
    <select value={value ?? ''} disabled={disabled} onChange={(event) => event.target.value && onChange(event.target.value as Category)}>
      {!value && <option value="">{placeholder}</option>}
      {categories.map((category) => (
        <option key={category.id} value={category.id}>
          {category.label}
        </option>
      ))}
    </select>
  );
}
