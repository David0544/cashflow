import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  question: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Asks before an action that cannot be undone; a click outside cancels. */
export function ConfirmDialog({ question, confirmLabel, onConfirm, onCancel }: Props) {
  const t = useT();
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <p>{question}</p>
        <div className="actions">
          <button onClick={onConfirm}>{confirmLabel}</button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </div>
      </div>
    </div>
  );
}
