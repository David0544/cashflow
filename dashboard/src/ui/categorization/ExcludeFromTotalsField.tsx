interface Props {
  checked: boolean;
  /** The fallback category cannot be left out (ADR-020). */
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}

/** "Leave out of totals" (ADR-020), shared by the add and edit category dialogs. */
export function ExcludeFromTotalsField({ checked, disabled = false, onChange }: Props) {
  return (
    <label className="field">
      <span>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} /> Leave out of totals
      </span>
      <span className="muted small">
        For money moved between your own accounts, or paid for someone who paid you back. Home counts it in no total, and the AI never picks
        this category: only you set it, by hand or with a rule.
      </span>
    </label>
  );
}
