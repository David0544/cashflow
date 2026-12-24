import type { TransactionCategory } from './categories.js';
import { AccountBalanceSnapshot, NormalizedTransaction } from './types.js';

export interface FirestoreAccountDoc extends AccountBalanceSnapshot {
  displayName?: string;
  currency: string;
  lastUpdatedIso: string;
}

// A transaction's category (ADR-013), written only by functions/src/categorization, whose
// api.ts holds the same shape. category null: an ask-each-time name not yet set manually.
// byUser: set manually on this transaction (true) or from the name map (false).
export interface TransactionClassification {
  category: TransactionCategory | null;
  subCategory: string | null;
  byUser: boolean;
  // True: from a name map entry an admin set (ADR-015); absent otherwise.
  byRule?: true;
}

// Stored in `transactions/{txId}` using merge writes so the classification survives re-scrapes.
export interface FirestoreTransactionDoc extends NormalizedTransaction {
  classification?: TransactionClassification;
  // Free text an admin wrote (functions/src/notes); absent when none. The scraper never sets it.
  note?: string;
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

// Stored in `system_events/{autoId}`: one history of builds, scraper container starts,
// scrape runs and categorization runs, shown in the dashboard's System tab. Kept forever (a few hundred a year).
// The functions keep a copy of these shapes in functions/src/system/api.ts.
export type SystemEventKind = 'build' | 'container_start' | 'scrape' | 'categorize';

interface SystemEventBase {
  // When it happened: a build's or scrape's finish time (a running build's start time), a container's start time.
  atIso: string;
  // Git commit the event belongs to; null when unknown (e.g. a local run).
  imageVersion: string | null;
  // Whether it succeeded; queried to find the last successful scrape.
  ok: boolean;
}

export interface BuildEventDetails {
  buildId: string;
  // Cloud Build's status: QUEUED or WORKING while in progress, then SUCCESS, FAILURE, TIMEOUT, CANCELLED, ...
  status: string;
  // Id of the first step that failed, e.g. "test"; null when none did.
  failedStep: string | null;
  durationMs: number | null;
  logUrl: string | null;
  // Each step's id and status, in order. Absent on events recorded before 2026-12-23.
  steps?: { id: string; status: string }[];
  // Cloud Build's reason for a failure (failureInfo.detail); null when it passed or gave none.
  error?: string | null;
  // Fingerprint of the scraper image this release ships (ADR-021); absent while it runs, when it
  // failed, and on releases before 2026-12-24.
  scraperFingerprint?: string;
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
  // True from the first account's scrape until the run ends; absent once it ended, and on records before 2026-12-23.
  running?: boolean;
  // Accounts the run means to scrape, set while running: the dashboard gives up on it after 2 minutes each.
  plannedAccounts?: number;
  // Accounts left out as already up to date; absent when none, and on records before 2026-12-24.
  skipped?: string[];
  // Set when the NAS ran an older scraper image than the newest release ships (ADR-021): that
  // release's commit, whose tag points at the image to run. Absent when it was up to date or
  // could not tell.
  newerImage?: string;
}

// A categorization run, written by the functions (functions/src/system/api.ts) when it ends.
export interface CategorizeEventDetails {
  // `manual`: "Categorize selected"; `scrape`: the job after a scrape.
  trigger: 'manual' | 'scrape';
  // Transactions the run looked at: the selection (less rows set manually, unless reset) or the uncategorized ones.
  considered: number;
  // Transactions whose category it wrote (changed); the others already had it.
  categorized: number;
  // Transactions by where their category came from: the map as it was, or the classifier in this run; absent on records before 2026-12-23 15:30.
  fromMap?: number;
  fromAi?: number;
  // Transactions whose name is ask-each-time (shown as "Needs category"); absent like fromMap.
  needCategory?: number;
  // The classifier used; null when every name was already in the map.
  model: string | null;
  newNames: number;
  askEachTimeNames: number;
  // Names the model failed on or skipped; their transactions wait for the next run.
  failedNames: number;
  // The first batch error, or why the whole run failed; null when none.
  error: string | null;
  durationMs: number;
  // True from the run's start until it ends; one still true long after was stopped. Absent on records written before 2026-12-23 12:00.
  running?: boolean;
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
  // Midnight UTC of the first day to scrape, when the admin chose it; absent: from the last
  // successful scrape. A chosen date comes with skipFreshWithinMs 0.
  startDateIso?: string;
}

// Where a running trust command is (ADR-017): logging in to the bank, waiting for the admin
// to type the SMS code in the dashboard, or checking the code at the bank.
export type TrustStep = 'logging-in' | 'waiting-for-code' | 'checking-code';

// Logs in to one account's bank with the SMS code an admin types, and saves the device trust
// its scrapes restore (ADR-017). Never run again after an interruption: a new run would send
// an SMS nobody asked for.
export interface FirestoreTrustCommandDoc {
  type: 'trust';
  // The one account whose bank should trust the NAS.
  accountIds: string[];
  source: 'manual';
  requestedBy: string;
  requestedAtIso: string;
  status: CommandStatus;
  startedAtIso: string | null;
  finishedAtIso: string | null;
  expiresAtIso: string;
  // Null until the scraper starts, and again once it ends.
  step: TrustStep | null;
  // The SMS code the admin typed; the scraper clears it the moment it reads it.
  code: string | null;
  // True when the bank refused the last code, so the dashboard asks for a new one.
  codeRefused: boolean;
  error: string | null;
}

export type FirestoreCommandDoc = FirestoreScrapeCommandDoc | FirestoreTrustCommandDoc;

export type FirestoreSystemEventDoc =
  | (SystemEventBase & { kind: 'build'; details: BuildEventDetails })
  | (SystemEventBase & { kind: 'container_start'; details: Record<string, never> })
  | (SystemEventBase & { kind: 'scrape'; details: ScrapeEventDetails })
  | (SystemEventBase & { kind: 'categorize'; details: CategorizeEventDetails });
