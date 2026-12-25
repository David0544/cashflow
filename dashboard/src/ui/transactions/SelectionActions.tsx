import { useState } from 'react';
import { useT } from '../../i18n/LanguageProvider.js';
import type { HomeTransaction } from '../../home/home-view.js';
import { selectionEditLabel, type SelectionAction, type SelectionEdit } from '../../transactions/transactions-view.js';
import { useBackToClose } from '../useBackToClose.js';
import { EditSelectionDialog } from './EditSelectionDialog.js';

interface Props {
  /** The selected transactions. */
  rows: readonly HomeTransaction[];
  shownCount: number;
  /** The action now running; every action waits for it. */
  busy?: SelectionAction;
  onApply: (edit: SelectionEdit) => void;
  onCategorize: () => void;
  onReset: () => void;
  onSelectAll: () => void;
  onClear: () => void;
}

/**
 * The Transactions tab's bar for the selected rows (admins only), shown while any row is
 * selected, floating at the bottom of the screen: clear (✕), the count, select all shown rows,
 * and Edit, whose window holds every action (EditSelectionDialog). New actions on the
 * selection go in that window.
 */
export function SelectionActions({ rows, shownCount, busy, onApply, onCategorize, onReset, onSelectAll, onClear }: Props) {
  const [editing, setEditing] = useState(false);
  const close = () => setEditing(false);
  // The phone's Back closes the window before it leaves selection mode.
  useBackToClose(editing, close);
  const m = useT().transactions;
  const selectedCount = rows.length;
  if (selectedCount === 0) {
    return null;
  }
  // Runs an action from the window, which closes: its result shows on the screen.
  const run = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <div className="selection-actions" role="toolbar" aria-label={m.selected(selectedCount)}>
      <button className="selection-clear" aria-label={m.clear} title={m.clearHint} onClick={onClear}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      <strong className="selection-count">{m.selected(selectedCount)}</strong>
      <button className="link" disabled={selectedCount === shownCount} title={m.selectAllHint} onClick={onSelectAll}>
        {m.selectAll}
      </button>
      <button className="selection-edit" disabled={busy !== undefined} onClick={() => setEditing(true)}>
        {selectionEditLabel(busy, m)}
      </button>
      {editing && (
        <EditSelectionDialog
          rows={rows}
          onApply={(edit) => run(() => onApply(edit))()}
          onCategorize={run(onCategorize)}
          onReset={run(onReset)}
          onCancel={close}
        />
      )}
    </div>
  );
}
