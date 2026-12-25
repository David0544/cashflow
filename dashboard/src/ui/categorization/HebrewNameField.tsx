import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
}

/** Optional Hebrew name of a category or sub-category (ADR-023); empty shows the English name in Hebrew. */
export function HebrewNameField({ value, maxLength, onChange }: Props) {
  const m = useT().categorization;
  return (
    <label className="field">
      {m.hebrewName} <span className="muted">{m.optional}</span>
      <input dir="rtl" lang="he" value={value} maxLength={maxLength} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}
