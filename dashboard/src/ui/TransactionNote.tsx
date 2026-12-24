/** A transaction's note under its description and memo, with its own label; nothing when there is none. */
export function TransactionNote({ note }: { note?: string }) {
  if (!note) {
    return null;
  }
  return (
    <div className="tx-note small" dir="auto">
      <span className="tx-note-label">Note:</span> {note}
    </div>
  );
}
