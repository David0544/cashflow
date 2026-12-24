// Contract of the scrape commands, shared with the dashboard (dashboard/src/admin imports
// it). The command shape mirrors FirestoreScrapeCommandDoc in shared/src/firestore-schema.ts,
// which the scraper reads and updates; functions cannot import the shared package, so keep
// both in step.
import type { ScrapeConfigResult } from '../system/api.js';

/** Firestore collection the scraper on the NAS listens to; admins' browsers read it too. */
export const COMMANDS_COLLECTION = 'commands';

/**
 * An account scraped successfully less than this long ago is not scraped again: "Scrape
 * now" answers "Already updated", and Scrape all skips it. Saves needless bank logins.
 */
export const FRESH_MINUTES = 15;

/**
 * How far back a chosen start date may go. Israeli banks and card sites serve about a year
 * of history; the scraper's SCRAPE_MAX_LOOKBACK_DAYS (default 365) clamps to it as well.
 */
export const MAX_START_DAYS_BACK = 365;

/** A manual command the NAS has not picked up by then is dropped instead of running late. */
export const MANUAL_EXPIRY_MINUTES = 10;

export type CommandStatus = 'pending' | 'running' | 'done' | 'failed' | 'expired';

export interface ScrapeCommandDoc {
  type: 'scrape';
  /** Accounts to scrape; null means all. */
  accountIds: string[] | null;
  source: 'schedule' | 'manual';
  /** Uid of the admin who asked; null for the schedule. */
  requestedBy: string | null;
  requestedAtIso: string;
  status: CommandStatus;
  startedAtIso: string | null;
  finishedAtIso: string | null;
  /** Per account scraped; accounts skipped as fresh are not in it. */
  results: Record<string, ScrapeConfigResult> | null;
  skipFreshWithinMs: number;
  /** Null for the schedule: it waits for the NAS as long as needed. */
  expiresAtIso: string | null;
  /** Accounts left out as fresh. */
  skipped: string[] | null;
  /** Set when the whole command failed (e.g. credentials could not be read). */
  error: string | null;
  /**
   * Midnight UTC of the first day to scrape, when the admin chose it; absent: from the last
   * successful scrape. A chosen date skips the freshness check (skipFreshWithinMs is 0).
   */
  startDateIso?: string;
}

/** Where a running trust command is (ADR-017). */
export type TrustStep = 'logging-in' | 'waiting-for-code' | 'checking-code';

/** Logs in to one account's bank with an SMS code the admin types, and saves the device trust (ADR-017). */
export interface TrustCommandDoc {
  type: 'trust';
  /** The one account whose bank should trust the NAS. */
  accountIds: string[];
  source: 'manual';
  requestedBy: string;
  requestedAtIso: string;
  status: CommandStatus;
  startedAtIso: string | null;
  finishedAtIso: string | null;
  expiresAtIso: string;
  /** Null until the scraper starts, and again once it ends. */
  step: TrustStep | null;
  /** The SMS code the admin typed; the scraper clears it the moment it reads it. */
  code: string | null;
  /** True when the bank refused the last code, so the dashboard asks for a new one. */
  codeRefused: boolean;
  error: string | null;
}

export type CommandDoc = ScrapeCommandDoc | TrustCommandDoc;

/** A command as the dashboard reads it: the stored fields plus the document id. */
export type ScrapeCommand = ScrapeCommandDoc & { id: string };
export type TrustCommand = TrustCommandDoc & { id: string };
export type Command = CommandDoc & { id: string };

/** The most accounts one scrape request may name. */
export const MAX_SCRAPE_ACCOUNTS = 50;

export interface RequestScrapeRequest {
  /** The accounts to scrape; absent for all of them. */
  accountIds?: string[];
  /**
   * The first day to scrape, YYYY-MM-DD, up to MAX_START_DAYS_BACK before today (Israel
   * time); the scrape always runs up to today. Absent: from the last successful scrape.
   */
  startDate?: string;
}

export type RequestScrapeResponse =
  /** A new command was queued. */
  | { outcome: 'queued'; commandId: string }
  /** A command covering this request is already waiting or running. */
  | { outcome: 'busy'; commandId: string }
  /** The one account asked for was scraped successfully within FRESH_MINUTES. */
  | { outcome: 'fresh'; lastSuccessAtIso: string };

/**
 * Banks whose scrapes need a device trust, renewed from the dashboard with an SMS code
 * (ADR-017). The scraper has the login for each (TRUST_LOGINS); keep both in step.
 */
export const DEVICE_TRUST_COMPANIES: readonly string[] = ['hapoalim'];

/** How long the scraper waits for the admin to type the SMS code, per code, before giving up. */
export const TRUST_CODE_WAIT_MINUTES = 5;

export interface RequestTrustRequest {
  accountId: string;
}

export type RequestTrustResponse =
  | { outcome: 'queued'; commandId: string }
  /** A trust for this account is already waiting or running. */
  | { outcome: 'busy'; commandId: string };

export interface SubmitTrustCodeRequest {
  commandId: string;
  code: string;
}

export const COMMAND_FUNCTIONS = {
  requestScrape: 'requestScrape',
  requestTrust: 'requestTrust',
  submitTrustCode: 'submitTrustCode'
} as const;
