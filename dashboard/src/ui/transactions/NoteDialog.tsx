import { useState } from 'react';
import { MAX_NOTE } from '../../../../functions/src/notes/api.js';

interface Props {
  count: number;
  /** The note the selected rows share; '' when they differ or have none. */
  initial: string;
  onSave: (note: string) => void;
  onCancel: () => void;
}

/** Writes one note on the selected transactions; saving it empty clears theirs. A click outside cancels. */
export function NoteDialog({ count, initial, onSave, onCancel }: Props) {
  const [note, setNote] = useState(initial);
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <form
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Note"
        onClick={(event) => event.stopPropagation()}
        onSubmit={(event) => {
          event.preventDefault();
          onSave(note);
        }}
      >
        <h2>Note on {count === 1 ? 'this transaction' : `${count} transactions`}</h2>
        <label className="field">
          Note <span className="muted">(leave empty to remove it{count > 1 ? '; replaces each one\'s note' : ''})</span>
          <textarea dir="auto" rows={4} value={note} maxLength={MAX_NOTE} autoFocus onChange={(event) => setNote(event.target.value)} />
        </label>
        <div className="actions">
          <button type="submit" disabled={note.trim() === initial.trim()}>
            Save
          </button>
          <button type="button" onClick={onCancel}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
