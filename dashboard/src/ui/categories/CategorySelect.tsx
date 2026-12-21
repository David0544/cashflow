import { CATEGORIES, optionLabel, type Category } from '../../categories/categories-view.js';

interface Props {
  value: Category | '';
  onChange: (category: Category | null) => void;
  /** The AI's answer, marked "(AI)" among the options. */
  aiCategory?: Category;
  /** Offer an empty choice (no category yet). */
  allowEmpty?: boolean;
  disabled?: boolean;
  className?: string;
  title?: string;
}

/** A dropdown of the fixed categories. */
export function CategorySelect({ value, onChange, aiCategory, allowEmpty, disabled, className, title }: Props) {
  return (
    <select
      value={value}
      disabled={disabled}
      className={className}
      title={title}
      onChange={(event) => onChange((event.target.value || null) as Category | null)}
    >
      {(allowEmpty || value === '') && <option value="">—</option>}
      {CATEGORIES.map((category) => (
        <option key={category} value={category}>
          {optionLabel(category, aiCategory)}
        </option>
      ))}
    </select>
  );
}
