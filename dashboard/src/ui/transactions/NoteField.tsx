import { useState } from 'react';
import { MAX_NOTE } from '../../../../functions/src/notes/api.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { PlusIcon, TrashIcon } from '../icons.js';

interface Props {
  value: string;
  onChange: (note: string) => void;
}

/**
 * A transaction's note, usually a few words: Add note while there is none, else one line with a
 * remove icon that clears it (Save then deletes it).
 */
export function NoteField({ value, onChange }: Props) {
  const [adding, setAdding] = useState(false);
  if (value === '' && !adding) {
    return <AddNoteButton onClick={() => setAdding(true)} />;
  }
  return (
    <NoteInput
      value={value}
      autoFocus={adding}
      onChange={onChange}
      onRemove={() => {
        setAdding(false);
        onChange('');
      }}
    />
  );
}

export function AddNoteButton({ onClick }: { onClick: () => void }) {
  const m = useT().transactions;
  return (
    <button type="button" className="link note-add" onClick={onClick}>
      <PlusIcon />
      {m.addNote}
    </button>
  );
}

/** One line for a note, with a remove icon at its end. */
export function NoteInput({ value, autoFocus, onChange, onRemove }: { value: string; autoFocus: boolean; onChange: (note: string) => void; onRemove: () => void }) {
  const m = useT().transactions;
  return (
    <div className="note-field">
      <input dir="auto" aria-label={m.note} placeholder={m.notePlaceholder} value={value} maxLength={MAX_NOTE} autoFocus={autoFocus} onChange={(event) => onChange(event.target.value)} />
      <button type="button" className="icon-button" aria-label={m.removeNote} title={m.removeNote} onClick={onRemove}>
        <TrashIcon />
      </button>
    </div>
  );
}
