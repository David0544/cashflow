import type { TransactionCategory } from './categories.js';
import { AccountBalanceSnapshot, NormalizedTransaction } from './types.js';

export type TransactionCadence = 'recurring' | 'one_off' | 'unknown';

export interface FirestoreAccountDoc extends AccountBalanceSnapshot {
  displayName?: string;
  currency: string;
  lastUpdatedIso: string;
}

export interface TransactionAiClassification {
  category: TransactionCategory;
  subCategory: string;
  cadence: TransactionCadence;
  confidence: number;
  model: string;
  classifiedAtIso: string;
}

// An admin's category for a transaction (ADR-012); wins over rules and AI. Written by
// functions/src/categorization, whose api.ts holds the same shapes.
export interface TransactionManualCategory {
  category: TransactionCategory;
  setBy: string;
  setAtIso: string;
}

// The category the dashboard shows, derived by precedence manual > rule > AI and written
// only by the functions' trigger and Apply.
export interface TransactionClassification {
  category: TransactionCategory;
  subCategory: string | null;
  source: 'manual' | 'rule' | 'ai';
  ruleId: string | null;
  ruleSetVersion: number | null;
  atIso: string;
}

// Stored in `transactions/{txId}` using merge writes so AI fields survive re-scrapes.
export interface FirestoreTransactionDoc extends NormalizedTransaction {
  // The model's latest answer, kept even when a rule or manual category wins.
  ai?: TransactionAiClassification;
  manual?: TransactionManualCategory;
  classification?: TransactionClassification;
  updatedAtIso: string;
  // Consecutive successful scrapes that omitted this pending doc; deleted at the threshold.
  pendingMissedRuns?: number;
}

// Stored in `scrape_state/{configId}`; drives where the next scrape of a config starts.
export interface FirestoreScrapeStateDoc {
  configId: string;
  // Start time of the last scrape whose results were fully persisted.
  lastSuccessAtIso: string;
  // Range start that scrape used, for debugging gaps.
  lastStartDateIso: string;
}

// Stored in `system_events/{autoId}`: one history of builds, scraper container starts and
// scrape runs, shown in the dashboard's Admin tab. Kept forever (a few hundred a year).
// The functions keep a copy of these shapes in functions/src/system/api.ts.
export type SystemEventKind = 'build' | 'container_start' | 'scrape';

interface SystemEventBase {
  // When it happened: a build's or scrape's finish time, a container's start time.
  atIso: string;
  // Git commit the event belongs to; null when unknown (e.g. a local run).
  imageVersion: string | null;
  // Whether it succeeded; queried to find the last successful scrape.
  ok: boolean;
}

export interface BuildEventDetails {
  buildId: string;
  // Cloud Build's final status: SUCCESS, FAILURE, TIMEOUT, CANCELLED, ...
  status: string;
  // Id of the first step that failed, e.g. "test"; null when none did.
  failedStep: string | null;
  durationMs: number | null;
  logUrl: string | null;
}

export type ScrapeConfigResult =
  | {
      status: 'ok';
      startDate: string;
      accountsUpdated: number;
      transactionsUpserted: number;
      transactionsSkipped: number;
      stalePendingRemoved: number;
    }
  | { status: 'error'; message: string };

export interface ScrapeEventDetails {
  startedAtIso: string;
  durationMs: number;
  // Per bank/card config id.
  results: Record<string, ScrapeConfigResult>;
  // Set when the run failed before any config ran (e.g. credentials could not be read).
  error?: string;
  // What started the run; absent on events written before commands existed.
  trigger?: ScrapeTrigger;
}

// `http`: the NAS cron calling POST /run-scrape. `schedule` and `manual`: a command.
export type ScrapeTrigger = 'http' | 'schedule' | 'manual';

// Stored in `commands/{id}`: work for the scraper on the NAS, which cannot be called from
// the cloud. Functions create commands; the scraper listens, claims one at a time and
// writes the outcome. Admins' browsers read them to follow progress (firestore.rules).
export type CommandStatus = 'pending' | 'running' | 'done' | 'failed' | 'expired';

export interface FirestoreScrapeCommandDoc {
  type: 'scrape';
  // Accounts (config ids) to scrape; null means all.
  accountIds: string[] | null;
  source: 'schedule' | 'manual';
  // Uid of the admin who asked; null for the schedule.
  requestedBy: string | null;
  requestedAtIso: string;
  status: CommandStatus;
  startedAtIso: string | null;
  finishedAtIso: string | null;
  // Per account scraped; accounts skipped as fresh are not in it.
  results: Record<string, ScrapeConfigResult> | null;
  // Accounts scraped successfully less than this long ago are skipped (not logged in to again).
  skipFreshWithinMs: number;
  // A command still pending after this is not run (the NAS was off); null: wait as long as needed.
  expiresAtIso: string | null;
  // Accounts left out because they were scraped successfully within the freshness window.
  skipped: string[] | null;
  // Set when the whole command failed (e.g. credentials could not be read).
  error: string | null;
}

export type FirestoreSystemEventDoc =
  | (SystemEventBase & { kind: 'build'; details: BuildEventDetails })
  | (SystemEventBase & { kind: 'container_start'; details: Record<string, never> })
  | (SystemEventBase & { kind: 'scrape'; details: ScrapeEventDetails });
