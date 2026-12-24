import { useT } from '../i18n/LanguageProvider.js';

/** A transaction's note under its description and memo, with its own label; nothing when there is none. */
export function TransactionNote({ note }: { note?: string }) {
  const t = useT();
  if (!note) {
    return null;
  }
  return (
    <div className="tx-note small" dir="auto">
      <span className="tx-note-label">{t.transactions.noteLabel}</span> {note}
    </div>
  );
}
