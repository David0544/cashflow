// Pure display rules for the Scrape… and Trust device… dialogs and the progress they start.
// No Firebase or React imports; tested in Node.
import {
  DEVICE_TRUST_COMPANIES,
  MAX_START_DAYS_BACK,
  type Command,
  type RequestScrapeRequest,
  type RequestScrapeResponse,
  type RequestTrustResponse,
  type ScrapeCommand,
  type TrustCommand
} from '../../../functions/src/commands/api.js';
import { formatDateTime } from '../format.js';
import { toDayString } from '../home/home-view.js';
import type { LastScrape } from './credentials-view.js';

/** True for a command still waiting for the NAS after its deadline: the NAS is off or down. */
export function isOverdue(command: Command, now: Date): boolean {
  return command.status === 'pending' && command.expiresAtIso !== null && now.getTime() > Date.parse(command.expiresAtIso);
}

/**
 * The newest waiting or running command that covers the account (null: the Scrape all
 * row, which follows only commands for all accounts). Commands are newest first.
 */
export function activeCommandFor(commands: Command[] | undefined, accountId: string | null): ScrapeCommand | undefined {
  return commands?.find(
    (command): command is ScrapeCommand =>
      command.type === 'scrape' &&
      (command.status === 'pending' || command.status === 'running') &&
      (accountId === null
        ? command.accountIds === null
        : command.accountIds === null || command.accountIds.includes(accountId))
  );
}

/** Progress text for an active command. */
export function describeProgress(command: ScrapeCommand, now: Date): string {
  if (command.status === 'running') {
    return 'Scraping…';
  }
  return isOverdue(command, now) ? "The NAS didn't respond" : 'Waiting for the NAS…';
}

/** Message after asking for a scrape; undefined when it was queued (progress shows instead). */
export function describeRequestOutcome(response: RequestScrapeResponse): string | undefined {
  switch (response.outcome) {
    case 'fresh':
      return `Already updated at ${formatDateTime(response.lastSuccessAtIso)}`;
    case 'busy':
      return 'Already waiting or running';
    case 'queued':
      return undefined;
  }
}

/**
 * The warning beside an account in the Scrape… dialog when its last scrape failed: a wrong
 * password tried again may lock the account at the bank. Undefined when it did not fail.
 */
export function retryWarning(lastScrape: LastScrape | undefined): string | undefined {
  if (lastScrape?.result.status !== 'error') {
    return undefined;
  }
  return (
    `Last scrape failed at ${formatDateTime(lastScrape.atIso)}: "${lastScrape.result.message}". ` +
    'Retrying with the same login may lock the account at the bank; update the login first.'
  );
}

/** What the Scrape… dialog holds: the accounts ticked, and where to start. */
export interface ScrapeForm {
  accountIds: string[];
  /** `last`: from each account's last successful scrape; `date`: from `startDate`. */
  from: 'last' | 'date';
  /** YYYY-MM-DD, as the date input gives it; used only with `from: 'date'`. */
  startDate: string;
}

/**
 * The form the dialog opens with: every account ticked except those whose last scrape
 * failed (see retryWarning), from the last scrape.
 */
export function initialScrapeForm(accounts: ReadonlyArray<{ id: string; lastScrape?: LastScrape }>): ScrapeForm {
  return {
    accountIds: accounts.filter((account) => retryWarning(account.lastScrape) === undefined).map((account) => account.id),
    from: 'last',
    startDate: ''
  };
}

/** The days a start date can be picked from: MAX_START_DAYS_BACK before today up to today. */
export function startDateBounds(now: Date): { min: string; max: string } {
  const earliest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - MAX_START_DAYS_BACK);
  return { min: toDayString(earliest), max: toDayString(now) };
}

/** Why the form cannot be sent yet, or undefined when it can. */
export function scrapeFormProblem(form: ScrapeForm, now: Date): string | undefined {
  if (form.accountIds.length === 0) {
    return 'Tick at least one account.';
  }
  if (form.from === 'date') {
    const { min, max } = startDateBounds(now);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) {
      return 'Pick the start date.';
    }
    if (form.startDate < min || form.startDate > max) {
      return `Pick a start date from ${min} to ${max}.`;
    }
  }
  return undefined;
}

/**
 * The request for a sendable form. With every account ticked it names none, so it counts
 * as a scrape of all, as the schedule's does (its summary shows above the table).
 */
export function scrapeRequest(form: ScrapeForm, allAccountIds: readonly string[]): RequestScrapeRequest {
  const all = allAccountIds.every((id) => form.accountIds.includes(id));
  return {
    ...(!all && { accountIds: allAccountIds.filter((id) => form.accountIds.includes(id)) }),
    ...(form.from === 'date' && { startDate: form.startDate })
  };
}

/**
 * The newest scrape, whoever asked (Scrape…, or the schedule), from the request until it
 * ends: which accounts, from when, and where it is, then e.g. "cal scraped, leumi already
 * up to date". Undefined when the recent commands hold no scrape.
 */
export function describeLatestScrape(commands: Command[] | undefined, now: Date): string | undefined {
  const last = commands?.find((command): command is ScrapeCommand => command.type === 'scrape');
  if (!last) {
    return undefined;
  }
  const what = last.accountIds === null ? (last.source === 'schedule' ? 'Scheduled scrape' : 'Scrape of all accounts') : `Scrape of ${last.accountIds.join(', ')}`;
  const from = last.startDateIso ? ` from ${formatDateTime(last.startDateIso, 'UTC').split(',')[0]}` : '';
  const label = `${what}${from} at ${formatDateTime(last.requestedAtIso)}`;
  switch (last.status) {
    case 'pending':
    case 'running':
      return `${label}: ${describeProgress(last, now)}`;
    case 'expired':
      return `${label}: the NAS didn't respond in time`;
    case 'failed':
      return `${label}: failed: ${last.error ?? 'unknown error'}`;
    case 'done': {
      const results = Object.entries(last.results ?? {});
      const named = (ids: string[], word: string) => (ids.length === 0 ? [] : [`${ids.join(', ')} ${word}`]);
      const parts = [
        ...named(results.filter(([, result]) => result.status === 'ok').map(([id]) => id), 'scraped'),
        ...named(results.filter(([, result]) => result.status === 'error').map(([id]) => id), 'failed (see its row)'),
        ...named(last.skipped ?? [], 'already up to date')
      ];
      return `${label}: ${parts.length > 0 ? parts.join('; ') : 'nothing to scrape'}`;
    }
  }
}

/** True for a bank whose scrapes need a device trust renewed with an SMS code (ADR-017). */
export function needsDeviceTrust(companyId: string): boolean {
  return DEVICE_TRUST_COMPANIES.includes(companyId);
}

/** The accounts the Trust device… dialog offers: those whose bank needs a device trust. */
export function trustAccounts<T extends { companyId: string }>(accounts: readonly T[]): T[] {
  return accounts.filter((account) => needsDeviceTrust(account.companyId));
}

/** The account's newest trust command, if the recent ones hold one. Commands are newest first. */
export function latestTrustFor(commands: Command[] | undefined, accountId: string): TrustCommand | undefined {
  return commands?.find(
    (command): command is TrustCommand => command.type === 'trust' && command.accountIds.includes(accountId)
  );
}

/**
 * What the Trust device control shows. `idle`: the button, with the last outcome as text;
 * `progress`: text only; `code`: a box for the SMS code, with the text as its prompt.
 */
export type TrustView = { kind: 'idle' | 'progress' | 'code'; text?: string };

export function describeTrust(command: TrustCommand | undefined, now: Date): TrustView {
  if (!command) {
    return { kind: 'idle' };
  }
  switch (command.status) {
    case 'pending':
      return isOverdue(command, now)
        ? { kind: 'idle', text: "The NAS didn't respond" }
        : { kind: 'progress', text: 'Waiting for the NAS…' };
    case 'running':
      if (command.step === 'waiting-for-code') {
        return {
          kind: 'code',
          text: command.codeRefused ? 'The bank refused that code. Enter the new SMS code' : 'Enter the SMS code from the bank'
        };
      }
      return { kind: 'progress', text: command.step === 'checking-code' ? 'Checking the code…' : 'Logging in to the bank…' };
    case 'done':
      return { kind: 'idle', text: `Trusted at ${formatDateTime(command.finishedAtIso)}` };
    case 'failed':
      return { kind: 'idle', text: `Trust failed: ${command.error ?? 'unknown error'}` };
    case 'expired':
      return { kind: 'idle', text: "The NAS didn't respond in time" };
  }
}

/** Message after asking for a trust; undefined when it was queued (progress shows instead). */
export function describeTrustRequestOutcome(response: RequestTrustResponse): string | undefined {
  return response.outcome === 'busy' ? 'A device trust is already in progress' : undefined;
}
