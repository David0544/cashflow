import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  onCategorize: () => void;
  onReset: () => void;
  disabled?: boolean;
  /** Why they are disabled, under them. */
  note?: string;
}

/**
 * Categorize and Reset of the selected rows, each with what it does, as a phone shows no hints;
 * under the manual category, set apart by a line, as the other ways to decide it.
 */
export function CategorizeResetActions({ onCategorize, onReset, disabled, note }: Props) {
  const m = useT().transactions;
  return (
    <div className="category-actions">
      <div className="dialog-action">
        <button disabled={disabled} onClick={onCategorize}>
          {m.categorize}
        </button>
        <span className="muted small">{m.categorizeHint}</span>
      </div>
      <div className="dialog-action">
        <button className="danger" disabled={disabled} onClick={onReset}>
          {m.reset}
        </button>
        <span className="muted small">{m.resetHint}</span>
      </div>
      {note && <p className="muted small">{note}</p>}
    </div>
  );
}
