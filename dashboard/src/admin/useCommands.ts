import { useEffect, useState } from 'react';
import type { Command, RequestScrapeRequest } from '../../../functions/src/commands/api.js';
import { useT } from '../i18n/LanguageProvider.js';
import { describeRequestOutcome, describeTrustRequestOutcome } from './commands-view.js';
import { requestScrape, requestTrust, submitTrustCode, watchRecentCommands } from './commands-service.js';
import { describeCallError, describeListenError } from './users-view.js';

// How often `now` advances, so "Waiting for the NAS…" turns into "didn't respond" on time.
const CLOCK_TICK_MS = 30_000;

/**
 * Live commands for the Settings tab. `request`, `requestTrust` and `submitCode` resolve to
 * a message to show, or undefined when it went through (progress then shows from the live list).
 */
export function useCommands() {
  const errors = useT().errors;
  const m = useT().settings;
  const [commands, setCommands] = useState<Command[]>();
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
        setError(describeListenError('scrapeProgress', failure, errors));
      }
    );
  }, []);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);

  async function request(scrape: RequestScrapeRequest): Promise<string | undefined> {
    try {
      return describeRequestOutcome(await requestScrape(scrape), m);
    } catch (caught) {
      return describeCallError(caught, errors);
    }
  }

  async function trust(accountId: string): Promise<string | undefined> {
    try {
      return describeTrustRequestOutcome(await requestTrust({ accountId }), m);
    } catch (caught) {
      return describeCallError(caught, errors);
    }
  }

  async function submitCode(commandId: string, code: string): Promise<string | undefined> {
    try {
      await submitTrustCode({ commandId, code });
      return undefined;
    } catch (caught) {
      return describeCallError(caught, errors);
    }
  }

  return { commands, error, now, request, trust, submitCode };
}
