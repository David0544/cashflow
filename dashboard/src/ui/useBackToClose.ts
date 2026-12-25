import { useEffect, useRef } from 'react';

let nextToken = 0;

/**
 * Lets the browser's (or the phone's) Back button close something open in the page, such as
 * selection mode or a dialog, instead of leaving for the previous tab. While `open`, a history
 * entry with the same URL is added (tabs follow the hash, so they do not change); Back removes
 * it and calls `close`. Closed another way, the entry is taken back off. Each user marks its
 * entry with its own token, so when several are open, Back closes only the topmost.
 */
export function useBackToClose(open: boolean, close: () => void): void {
  const latestClose = useRef(close);
  latestClose.current = close;

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const token = ++nextToken;
    window.history.pushState({ backToClose: token }, '');
    let leftByBack = false;
    const onPopState = (event: PopStateEvent) => {
      // Back to our own entry means one above it closed; leaving it means Back was ours.
      if ((event.state as { backToClose?: number } | null)?.backToClose !== token) {
        leftByBack = true;
        latestClose.current();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (!leftByBack && (window.history.state as { backToClose?: number } | null)?.backToClose === token) {
        window.history.back();
      }
    };
  }, [open]);
}
