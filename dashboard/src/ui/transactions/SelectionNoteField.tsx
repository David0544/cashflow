import { useState } from 'react';
import { useT } from '../../i18n/LanguageProvider.js';
import { NoteIcon, TrashIcon } from '../icons.js';
import { AddNoteButton, NoteInput } from './NoteField.js';

interface Props {
  /** How many of the selected rows have a note, and how many are selected. */
  withNote: number;
  selected: number;
  value: string;
  onChange: (note: string) => void;
  /** Whether Apply removes the notes the rows have. */
  removing: boolean;
  onRemovingChange: (removing: boolean) => void;
}

/**
 * The selection window's note line. When some rows have a note it says how many, with Add note
 * (a new note replaces theirs) and a remove icon (Apply removes theirs, until undone); otherwise
 * it is the one transaction's note line.
 */
export function SelectionNoteField({ withNote, selected, value, onChange, removing, onRemovingChange }: Props) {
  const m = useT().transactions;
  const [adding, setAdding] = useState(false);

  if (removing) {
    return (
      <div className="note-status removing">
        <NoteIcon />
        <span>{m.notesWillGo(withNote)}</span>
        <button type="button" className="link" onClick={() => onRemovingChange(false)}>
          {m.keepNotes}
        </button>
      </div>
    );
  }
  if (value === '' && !adding) {
    return withNote === 0 ? (
      <AddNoteButton onClick={() => setAdding(true)} />
    ) : (
      <div className="note-status">
        <NoteIcon />
        <span>{m.notesOnSome(withNote, selected)}</span>
        <AddNoteButton onClick={() => setAdding(true)} />
        <button type="button" className="icon-button" aria-label={m.removeNotes} title={m.removeNotes} onClick={() => onRemovingChange(true)}>
          <TrashIcon />
        </button>
      </div>
    );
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
