import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  question: string;
  onChoose: (resetManual: boolean) => void;
  onCancel: () => void;
}

/** "Categorize selected"'s question when some selected rows have a category set manually. */
export function ResetManualDialog({ question, onChoose, onCancel }: Props) {
  const t = useT();
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <p>{question}</p>
        <div className="actions">
          <button onClick={() => onChoose(true)}>{t.transactions.resetThemToo}</button>
          <button onClick={() => onChoose(false)}>{t.transactions.skipThem}</button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </div>
      </div>
    </div>
  );
}
