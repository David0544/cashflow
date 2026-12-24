// Pure rules for scrape and trust commands: request parsing, whether to queue, and the new
// command document. No Firebase imports; tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import { isAccountId } from '../credentials/logic.js';
import {
  FRESH_MINUTES,
  MANUAL_EXPIRY_MINUTES,
  MAX_SCRAPE_ACCOUNTS,
  MAX_START_DAYS_BACK,
  type RequestScrapeResponse,
  type RequestTrustResponse,
  type ScrapeCommandDoc,
  type SubmitTrustCodeRequest,
  type TrustCommandDoc
} from './api.js';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

/** A waiting or running command, as far as deciding a new request needs it. */
export interface ActiveCommand {
  id: string;
  accountIds: string[] | null;
  status: 'pending' | 'running';
  expiresAtIso: string | null;
}

/** Today's date in Israel, YYYY-MM-DD, which is what the admin's calendar shows. */
export function israelDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(now);
}

/**
 * Validates a requestScrape request: a list of account names (duplicates dropped), or
 * none for all accounts, and an optional start date (a real YYYY-MM-DD day, not after
 * today and at most MAX_START_DAYS_BACK before it).
 */
export function parseRequestScrape(data: unknown, now = new Date()): { accountIds: string[] | null; startDate?: string } {
  const { accountIds, startDate } = (data ?? {}) as { accountIds?: unknown; startDate?: unknown };
  if (
    accountIds !== undefined &&
    (!Array.isArray(accountIds) || accountIds.length === 0 || accountIds.length > MAX_SCRAPE_ACCOUNTS || !accountIds.every(isAccountId))
  ) {
    throw new RequestError('invalid-argument', `accountIds must list 1 to ${MAX_SCRAPE_ACCOUNTS} valid account names.`);
  }
  const parsed = { accountIds: accountIds === undefined ? null : [...new Set(accountIds as string[])] };
  if (startDate === undefined) {
    return parsed;
  }
  const day = typeof startDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(startDate) ? new Date(`${startDate}T00:00:00.000Z`) : undefined;
  // Date accepts 2026-02-31 as March 3rd; the round trip catches it.
  if (!day || Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== startDate) {
    throw new RequestError('invalid-argument', 'startDate must be a date written YYYY-MM-DD.');
  }
  const today = israelDate(now);
  const earliest = new Date(Date.parse(`${today}T00:00:00.000Z`) - MAX_START_DAYS_BACK * DAY_MS).toISOString().slice(0, 10);
  if (startDate > today || startDate < earliest) {
    throw new RequestError('invalid-argument', `The start date must be between ${earliest} and ${today}.`);
  }
  return { ...parsed, startDate };
}

/**
 * Whether to queue a scrape. Busy: a waiting or running command already covers one of its
 * accounts (for a list, any command that includes one of them or covers all; for all,
 * another all). A pending command past its deadline does not count: the NAS was off, and
 * it will be dropped when the NAS is back, so a new request must be possible meanwhile.
 * Fresh: a single account (`lastSuccessAtIso` is its own) scraped successfully within
 * FRESH_MINUTES, unless the admin chose a start date (they want those days, however fresh
 * the rest is). For several accounts, the scraper skips the fresh ones itself.
 */
export function decideScrapeRequest(params: {
  accountIds: string[] | null;
  startDate?: string;
  active: ActiveCommand[];
  lastSuccessAtIso: string | undefined;
  now: Date;
}): RequestScrapeResponse | { outcome: 'queue' } {
  const { accountIds, startDate, active, lastSuccessAtIso, now } = params;
  const covering = active.find(
    (command) =>
      !(command.status === 'pending' && command.expiresAtIso !== null && now.getTime() > Date.parse(command.expiresAtIso)) &&
      (command.accountIds === null || (accountIds !== null && command.accountIds.some((id) => accountIds.includes(id))))
  );
  if (covering) {
    return { outcome: 'busy', commandId: covering.id };
  }
  if (accountIds?.length === 1 && startDate === undefined && lastSuccessAtIso && now.getTime() - Date.parse(lastSuccessAtIso) < FRESH_MINUTES * MINUTE_MS) {
    return { outcome: 'fresh', lastSuccessAtIso };
  }
  return { outcome: 'queue' };
}

/**
 * The document for a new scrape command. Manual ones expire; the schedule's wait. A chosen
 * start date is stored as its midnight UTC, the same calendar day wherever the NAS runs in
 * Israel or UTC, and turns off the freshness skip.
 */
export function newScrapeCommand(params: {
  accountIds: string[] | null;
  startDate?: string;
  source: ScrapeCommandDoc['source'];
  requestedBy: string | null;
  now: Date;
}): ScrapeCommandDoc {
  const { accountIds, startDate, source, requestedBy, now } = params;
  const chosen = startDate === undefined ? {} : { startDateIso: `${startDate}T00:00:00.000Z`, skipFreshWithinMs: 0 };
  return {
    type: 'scrape',
    accountIds,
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
    error: null,
    ...chosen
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
