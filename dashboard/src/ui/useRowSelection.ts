import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from 'react';
import { clickSelects, isSelectAllKey, nextSelection } from '../transactions/transactions-view.js';

/** How long a touch must stay down to start selection mode, as on phones. */
const LONG_PRESS_MS = 500;
/** A touch that moves farther than this is a scroll, not a long press. */
const MOVE_TOLERANCE_PX = 10;

/**
 * Row selection for a table, as in a file manager: a click selects only that row, Ctrl or
 * ⌘-click adds or removes one, Shift-click selects a range from the last row clicked (with
 * Ctrl, added to the selection). On a touch screen only a long press selects: it selects a row
 * and starts selection mode, in which taps add or remove rows, until nothing is selected. Space or
 * Enter on a focused row acts as a click, and Ctrl+A (⌘A) selects every row shown. Clicks on controls inside a row (a dropdown, a
 * button, a link) do not select it. Returns whether touch selection mode is on, and the
 * props to spread on each selectable row.
 */
export function useRowSelection(rowIds: readonly string[], selected: ReadonlySet<string>, setSelected: (next: Set<string>) => void) {
  // The row last clicked, where a Shift-click's range starts.
  const [anchor, setAnchor] = useState<string>();
  const [touchMode, setTouchMode] = useState(false);
  const press = useRef<{ timer: number; x: number; y: number } | undefined>(undefined);
  // A long press may be followed by a click on release, which must not undo it. Some phones
  // send none, so each new press clears this: only the long press's own click is skipped.
  const skipClick = useRef(false);
  // How the last press came, as a click does not say: a tap selects only in selection mode.
  const pointerType = useRef('mouse');
  const selecting = touchMode && selected.size > 0;

  // The listener lives on the document, so it reads the latest rows through a ref.
  const latest = useRef({ rowIds, setSelected });
  latest.current = { rowIds, setSelected };
  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      const target = event.target as HTMLElement;
      // Ctrl+A in a field selects its text, and an open dialog owns the keyboard.
      const inField = target.closest('input, textarea, select, [contenteditable="true"]') !== null;
      if (!isSelectAllKey(event) || inField || document.querySelector('[aria-modal="true"]')) {
        return;
      }
      event.preventDefault();
      latest.current.setSelected(new Set(latest.current.rowIds));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, []);

  const choose = (id: string, add: boolean, range: boolean) => {
    setSelected(nextSelection(rowIds, selected, { id, anchor, add, range }));
    setAnchor(id);
  };
  const cancelPress = () => {
    if (press.current) {
      window.clearTimeout(press.current.timer);
      press.current = undefined;
    }
  };
  const onControl = (event: { target: EventTarget }) => (event.target as HTMLElement).closest('select, button, a, input, textarea') !== null;

  const rowProps = (id: string) => ({
    'aria-selected': selected.has(id),
    tabIndex: 0,
    // Keeps a Shift-click, or a double-click, from selecting the page's text.
    onMouseDown: (event: MouseEvent) => (event.shiftKey || event.detail > 1) && event.preventDefault(),
    onPointerDown: (event: PointerEvent) => {
      skipClick.current = false;
      pointerType.current = event.pointerType;
      if (event.pointerType !== 'touch' || onControl(event)) {
        return;
      }
      cancelPress();
      const timer = window.setTimeout(() => {
        press.current = undefined;
        skipClick.current = true;
        setTouchMode(true);
        if (!selected.has(id)) {
          setSelected(new Set([...(selecting ? selected : []), id]));
        }
        setAnchor(id);
      }, LONG_PRESS_MS);
      press.current = { timer, x: event.clientX, y: event.clientY };
    },
    onPointerMove: (event: PointerEvent) => {
      if (press.current && Math.hypot(event.clientX - press.current.x, event.clientY - press.current.y) > MOVE_TOLERANCE_PX) {
        cancelPress();
      }
    },
    onPointerUp: cancelPress,
    onPointerCancel: cancelPress,
    // A long press would otherwise open the phone's text or link menu.
    onContextMenu: (event: MouseEvent) => (press.current || skipClick.current) && event.preventDefault(),
    onClick: (event: MouseEvent) => {
      if (skipClick.current) {
        skipClick.current = false;
        return;
      }
      if (!onControl(event) && clickSelects(pointerType.current, selecting)) {
        choose(id, event.ctrlKey || event.metaKey || selecting, event.shiftKey);
      }
    },
    onKeyDown: (event: KeyboardEvent) => {
      if (event.target === event.currentTarget && (event.key === ' ' || event.key === 'Enter')) {
        event.preventDefault();
        choose(id, event.ctrlKey || event.metaKey, event.shiftKey);
      }
    }
  });
  return { selecting, rowProps };
}
