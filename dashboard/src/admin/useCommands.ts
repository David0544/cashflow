import { useEffect, useRef, useState } from 'react';
import type { ScrapeCommand } from '../../../functions/src/commands/api.js';
import { anyFinished, describeRequestOutcome } from './commands-view.js';
import { requestScrape, watchRecentCommands } from './commands-service.js';
import { describeCallError } from './users-view.js';

// How often `now` advances, so "Waiting for the NAS…" turns into "didn't respond" on time.
const CLOCK_TICK_MS = 30_000;

/**
 * Live scrape commands for the Admin tab. `onFinished` runs when a waiting or running
 * command finishes, so the caller can reload the history (and each row's last scrape).
 * `request` resolves to a message to show, or undefined when the scrape was queued.
 */
export function useCommands(onFinished: () => void) {
  const [commands, setCommands] = useState<ScrapeCommand[]>();
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => new Date());

  // A ref, so a new callback each render does not restart the listener.
  const onFinishedRef = useRef(onFinished);
  onFinishedRef.current = onFinished;

  useEffect(() => {
    let previous: ScrapeCommand[] | undefined;
    return watchRecentCommands(
      (next) => {
        if (previous && anyFinished(previous, next)) {
          onFinishedRef.current();
        }
        previous = next;
        setCommands(next);
        setError(undefined);
      },
      (failure) => {
        console.error('Scrape progress listener failed:', failure);
        const code = (failure as { code?: string }).code;
        setError(`Could not follow scrape progress${code ? ` (${code})` : ''}. Reload the page.`);
      }
    );
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  async function request(accountId?: string): Promise<string | undefined> {
    try {
      return describeRequestOutcome(await requestScrape(accountId ? { accountId } : {}));
    } catch (caught) {
      return describeCallError(caught);
    }
  }

  return { commands, error, now, request };
}
