// Pure rules for scrape and trust commands: request parsing, whether to queue, and the new
// command document. No Firebase imports; tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import { isAccountId } from '../credentials/logic.js';
import {
  FRESH_MINUTES,
  MANUAL_EXPIRY_MINUTES,
  type RequestScrapeResponse,
  type RequestTrustResponse,
  type ScrapeCommandDoc,
  type SubmitTrustCodeRequest,
  type TrustCommandDoc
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

/** Validates a requestTrust request: the account whose bank should trust the NAS. */
export function parseRequestTrust(data: unknown): { accountId: string } {
  const accountId = (data as { accountId?: unknown } | null | undefined)?.accountId;
  if (!isAccountId(accountId)) {
    throw new RequestError('invalid-argument', 'accountId is not a valid account name.');
  }
  return { accountId };
}

/**
 * Whether to queue a trust: not while another trust of the same account waits or runs
 * (each sends an SMS). A pending one past its deadline does not count, as for scrapes.
 */
export function decideTrustRequest(params: {
  accountId: string;
  active: Array<ActiveCommand & { type: string }>;
  now: Date;
}): RequestTrustResponse | { outcome: 'queue' } {
  const { accountId, active, now } = params;
  const covering = active.find(
    (command) =>
      command.type === 'trust' &&
      command.accountIds?.includes(accountId) &&
      !(command.status === 'pending' && command.expiresAtIso !== null && now.getTime() > Date.parse(command.expiresAtIso))
  );
  return covering ? { outcome: 'busy', commandId: covering.id } : { outcome: 'queue' };
}

/** The document for a new trust command; like a manual scrape, it expires if the NAS is off. */
export function newTrustCommand(params: { accountId: string; requestedBy: string; now: Date }): TrustCommandDoc {
  const { accountId, requestedBy, now } = params;
  return {
    type: 'trust',
    accountIds: [accountId],
    source: 'manual',
    requestedBy,
    requestedAtIso: now.toISOString(),
    status: 'pending',
    startedAtIso: null,
    finishedAtIso: null,
    expiresAtIso: new Date(now.getTime() + MANUAL_EXPIRY_MINUTES * MINUTE_MS).toISOString(),
    step: null,
    code: null,
    codeRefused: false,
    error: null
  };
}

/** Validates a submitTrustCode request. Spaces and dashes in the code are dropped. */
export function parseSubmitTrustCode(data: unknown): SubmitTrustCodeRequest {
  const { commandId, code } = (data ?? {}) as { commandId?: unknown; code?: unknown };
  if (typeof commandId !== 'string' || !/^[A-Za-z0-9]{1,64}$/.test(commandId)) {
    throw new RequestError('invalid-argument', 'commandId is not a valid command id.');
  }
  const digits = typeof code === 'string' ? code.replace(/[\s-]/g, '') : '';
  if (!/^\d{4,8}$/.test(digits)) {
    throw new RequestError('invalid-argument', 'The code must be 4 to 8 digits.');
  }
  return { commandId, code: digits };
}

/**
 * The fields to write for a submitted code, or why it cannot be taken: the command must be
 * a trust that is waiting for a code right now (not one that ended or is checking a code).
 */
export function acceptTrustCode(
  command: Pick<TrustCommandDoc, 'type' | 'status' | 'step'> | undefined,
  code: string
): Pick<TrustCommandDoc, 'code' | 'step' | 'codeRefused'> {
  if (!command || command.type !== 'trust') {
    throw new RequestError('not-found', 'No such device trust.');
  }
  if (command.status !== 'running' || command.step !== 'waiting-for-code') {
    throw new RequestError('failed-precondition', 'This device trust is not waiting for a code.');
  }
  return { code, step: 'checking-code', codeRefused: false };
}
