import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  checked: boolean;
  /** The fallback category cannot be left out (ADR-020). */
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

/** "Leave out of totals" (ADR-020), shared by the add and edit category dialogs. */
export function ExcludeFromTotalsField({ checked, disabled = false, onChange }: Props) {
  const m = useT().categorization;
  return (
    <label className="field">
      <span>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /> {m.leaveOut}
      </span>
      <span className="muted small">{m.leaveOutHint}</span>
    </label>
  );
}
