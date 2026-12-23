import { useState, type KeyboardEvent, type MouseEvent } from 'react';
import { clickSelection } from '../transactions/transactions-view.js';

/**
 * Row selection by click for a table: a click selects or clears a row, shift-click selects
 * a block from the last row clicked, Space or Enter on a focused row does the same.
 * Returns the props to spread on each selectable row. Clicks on controls inside a row
 * (a dropdown, a button, a link) do not select it.
 */
export function useRowSelection(rowIds: readonly string[], selected: ReadonlySet<string>, select: (ids: readonly string[], on: boolean) => void) {
  // The row last clicked, where a shift-click's block starts.
  const [anchor, setAnchor] = useState<string>();
  const toggle = (id: string, shift: boolean) => {
    const { ids, on } = clickSelection(rowIds, selected, id, anchor, shift);
    select(ids, on);
    setAnchor(id);
  };
  return (id: string) => ({
    'aria-selected': selected.has(id),
    tabIndex: 0,
    // Keeps a shift-click from selecting the page's text.
    onMouseDown: (event: MouseEvent) => event.shiftKey && event.preventDefault(),
    onClick: (event: MouseEvent) => {
      if (!(event.target as HTMLElement).closest('select, button, a, input')) {
        toggle(id, event.shiftKey);
      }
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.target === event.currentTarget && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        toggle(id, event.shiftKey);
      }
    }
  });
}
