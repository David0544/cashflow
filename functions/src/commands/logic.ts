// Pure rules for scrape commands: request parsing, whether to queue, and the new command
// document. No Firebase imports; tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import { isAccountId } from '../bank-accounts/logic.js';
import {
  FRESH_MINUTES,
  MANUAL_EXPIRY_MINUTES,
  type RequestScrapeResponse,
  type ScrapeCommandDoc
} from './api.js';

const MINUTE_MS = 60_000;

/** A waiting or running command, as far as deciding a new request needs it. */
export interface ActiveCommand {
  id: string;
  accountIds: string[] | null;
  status: 'pending' | 'running';
  expiresAtIso: string | null;
}

/** Validates a requestScrape request: an account name, or nothing for all accounts. */
export function parseRequestScrape(data: unknown): { accountId: string | null } {
  const accountId = (data as { accountId?: unknown } | null | undefined)?.accountId;
  if (accountId === undefined) {
    return { accountId: null };
  }
  if (!isAccountId(accountId)) {
    throw new RequestError('invalid-argument', 'accountId is not a valid account name.');
  }
  return { accountId };
}

/**
 * Whether to queue a scrape. Busy: a waiting or running command already covers it (for
 * one account, any command that includes it or covers all; for all, another all). A
 * pending command past its deadline does not count: the NAS was off, and it will be
 * dropped when the NAS is back, so a new request must be possible meanwhile. Fresh:
 * one account scraped successfully within FRESH_MINUTES. For all, freshness is decided by
 * the scraper per account, which skips the fresh ones.
 */
export function decideScrapeRequest(params: {
  accountId: string | null;
  active: ActiveCommand[];
  lastSuccessAtIso: string | undefined;
  now: Date;
}): RequestScrapeResponse | { outcome: 'queue' } {
  const { accountId, active, lastSuccessAtIso, now } = params;
  const covering = active.find(
    (command) =>
      !(command.status === 'pending' && command.expiresAtIso !== null && now.getTime() > Date.parse(command.expiresAtIso)) &&
      (command.accountIds === null || (accountId !== null && command.accountIds.includes(accountId)))
  );
  if (covering) {
    return { outcome: 'busy', commandId: covering.id };
  }
  if (accountId !== null && lastSuccessAtIso && now.getTime() - Date.parse(lastSuccessAtIso) < FRESH_MINUTES * MINUTE_MS) {
    return { outcome: 'fresh', lastSuccessAtIso };
  }
  return { outcome: 'queue' };
}

/** The document for a new scrape command. Manual ones expire; the schedule's wait. */
export function newScrapeCommand(params: {
  accountId: string | null;
  source: ScrapeCommandDoc['source'];
  requestedBy: string | null;
  now: Date;
}): ScrapeCommandDoc {
  const { accountId, source, requestedBy, now } = params;
  return {
    type: 'scrape',
    accountIds: accountId === null ? null : [accountId],
    source,
    requestedBy,
    requestedAtIso: now.toISOString(),
    status: 'pending',
    startedAtIso: null,
    finishedAtIso: null,
    results: null,
    skipFreshWithinMs: FRESH_MINUTES * MINUTE_MS,
    expiresAtIso: source === 'manual' ? new Date(now.getTime() + MANUAL_EXPIRY_MINUTES * MINUTE_MS).toISOString() : null,
    skipped: null,
    error: null
  };
}
