import { CATEGORIES, CATEGORY_LABELS, type Category } from '../../transactions/transactions-view.js';

interface Props {
  value: Category | null | undefined;
  onChange: (category: Category) => void;
  disabled?: boolean;
}

/** A dropdown of the fixed categories; "—" while there is none, not choosable back. */
export function CategorySelect({ value, onChange, disabled }: Props) {
  return (
    <select value={value ?? ''} disabled={disabled} onChange={(event) => event.target.value && onChange(event.target.value as Category)}>
      {!value && <option value="">—</option>}
      {CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {CATEGORY_LABELS[category]}
        </option>
      ))}
    </select>
  );
}
