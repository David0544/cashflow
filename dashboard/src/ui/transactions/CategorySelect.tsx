import { CATEGORIES, CATEGORY_LABELS, type Category } from '../../transactions/transactions-view.js';

interface Props {
  value: Category | null | undefined;
  onChange: (category: Category) => void;
  disabled?: boolean;
  /** Shown while there is no category; not choosable back. */
  placeholder?: string;
}

/** A dropdown of the fixed categories. */
export function CategorySelect({ value, onChange, disabled, placeholder = '—' }: Props) {
  return (
    <select value={value ?? ''} disabled={disabled} onChange={(event) => event.target.value && onChange(event.target.value as Category)}>
      {!value && <option value="">{placeholder}</option>}
      {CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {CATEGORY_LABELS[category]}
        </option>
      ))}
    </select>
  );
}
