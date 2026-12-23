import { useEffect, useState } from 'react';
import type { ScrapeCommand } from '../../../functions/src/commands/api.js';
import { describeRequestOutcome } from './commands-view.js';
import { requestScrape, watchRecentCommands } from './commands-service.js';
import { describeCallError, describeListenError } from './users-view.js';

// How often `now` advances, so "Waiting for the NAS…" turns into "didn't respond" on time.
const CLOCK_TICK_MS = 30_000;

/**
 * Live scrape commands for the Settings tab. `request` resolves to a message to show, or
 * undefined when the scrape was queued (its progress then shows from the live list).
 */
export function useCommands() {
  const [commands, setCommands] = useState<ScrapeCommand[]>();
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    return watchRecentCommands(
      (next) => {
        setCommands(next);
        setError(undefined);
      },
      (failure) => {
        console.error('Scrape progress listener failed:', failure);
        setError(describeListenError('scrape progress', failure));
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
