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
}

/** A command as the dashboard reads it: the stored fields plus the document id. */
export type ScrapeCommand = ScrapeCommandDoc & { id: string };

export interface RequestScrapeRequest {
  /** The account to scrape; absent for Scrape all. */
  accountId?: string;
}

export type RequestScrapeResponse =
  /** A new command was queued. */
  | { outcome: 'queued'; commandId: string }
  /** A command covering this request is already waiting or running. */
  | { outcome: 'busy'; commandId: string }
  /** The account was scraped successfully within FRESH_MINUTES. */
  | { outcome: 'fresh'; lastSuccessAtIso: string };

export const COMMAND_FUNCTIONS = {
  requestScrape: 'requestScrape'
} as const;
