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
import { en, type Messages } from '../i18n/en.js';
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
export function describeProgress(command: ScrapeCommand, now: Date, m: Messages['settings'] = en.settings): string {
  if (command.status === 'running') {
    return m.scraping;
  }
  return isOverdue(command, now) ? m.scraperNoResponse : m.waitingForScraper;
}

/** Message after asking for a scrape; undefined when it was queued (progress shows instead). */
export function describeRequestOutcome(response: RequestScrapeResponse, m: Messages['settings'] = en.settings): string | undefined {
  switch (response.outcome) {
    case 'fresh':
      return m.alreadyUpdated(formatDateTime(response.lastSuccessAtIso));
    case 'busy':
      return m.alreadyBusy;
    case 'queued':
      return undefined;
  }
}

/**
 * The warning beside an account in the Scrape… dialog when its last scrape failed: a wrong
 * password tried again may lock the account at the bank. Undefined when it did not fail.
 */
export function retryWarning(lastScrape: LastScrape | undefined, m: Messages['settings'] = en.settings): string | undefined {
  if (lastScrape?.result.status !== 'error') {
    return undefined;
  }
  return m.retryWarning(formatDateTime(lastScrape.atIso), lastScrape.result.message);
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
export function scrapeFormProblem(form: ScrapeForm, now: Date, m: Messages['settings'] = en.settings): string | undefined {
  if (form.accountIds.length === 0) {
    return m.tickAccount;
  }
  if (form.from === 'date') {
    const { min, max } = startDateBounds(now);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) {
      return m.pickStartDate;
    }
    if (form.startDate < min || form.startDate > max) {
      return m.pickStartBetween(min, max);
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
export function describeLatestScrape(commands: Command[] | undefined, now: Date, m: Messages['settings'] = en.settings): string | undefined {
  const last = commands?.find((command): command is ScrapeCommand => command.type === 'scrape');
  if (!last) {
    return undefined;
  }
  const what = last.accountIds === null ? (last.source === 'schedule' ? m.scheduledScrape : m.scrapeOfAll) : m.scrapeOf(last.accountIds.join(', '));
  const from = last.startDateIso ? formatDateTime(last.startDateIso, 'UTC').split(',')[0] : '';
  const label = m.scrapeLabel(what, from, formatDateTime(last.requestedAtIso));
  switch (last.status) {
    case 'pending':
    case 'running':
      return `${label}: ${describeProgress(last, now, m)}`;
    case 'expired':
      return `${label}: ${m.latestTimedOut}`;
    case 'failed':
      return `${label}: ${m.latestFailed(last.error ?? m.unknownError)}`;
    case 'done': {
      const results = Object.entries(last.results ?? {});
      const named = (ids: string[], say: (ids: string) => string) => (ids.length === 0 ? [] : [say(ids.join(', '))]);
      const parts = [
        ...named(results.filter(([, result]) => result.status === 'ok').map(([id]) => id), m.scraped),
        ...named(results.filter(([, result]) => result.status === 'error').map(([id]) => id), m.scrapeFailed),
        ...named(last.skipped ?? [], m.upToDate)
      ];
      return `${label}: ${parts.length > 0 ? parts.join('; ') : m.nothingToScrape}`;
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

export function describeTrust(command: TrustCommand | undefined, now: Date, m: Messages['settings'] = en.settings): TrustView {
  if (!command) {
    return { kind: 'idle' };
  }
  switch (command.status) {
    case 'pending':
      return isOverdue(command, now)
        ? { kind: 'idle', text: m.scraperNoResponse }
        : { kind: 'progress', text: m.waitingForScraper };
    case 'running':
      if (command.step === 'waiting-for-code') {
        return {
          kind: 'code',
          text: command.codeRefused ? m.codeRefused : m.enterCode
        };
      }
      return { kind: 'progress', text: command.step === 'checking-code' ? m.checkingCode : m.loggingIn };
    case 'done':
      return { kind: 'idle', text: m.trustedAt(formatDateTime(command.finishedAtIso)) };
    case 'failed':
      return { kind: 'idle', text: m.trustFailed(command.error ?? m.unknownError) };
    case 'expired':
      return { kind: 'idle', text: m.scraperTimedOut };
  }
}

/** Message after asking for a trust; undefined when it was queued (progress shows instead). */
export function describeTrustRequestOutcome(response: RequestTrustResponse, m: Messages['settings'] = en.settings): string | undefined {
  return response.outcome === 'busy' ? m.trustBusy : undefined;
}
