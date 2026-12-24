// Shape of the system history, shared with the dashboard (dashboard/src/admin imports it),
// which reads the collection directly under firestore.rules. The event shapes mirror
// FirestoreSystemEventDoc in shared/src/firestore-schema.ts, which the scraper writes;
// functions cannot import the shared package, so keep both in step.

export type SystemEventKind = 'build' | 'container_start' | 'scrape' | 'categorize';

export interface BuildEventDetails {
  buildId: string;
  /** Cloud Build's status: QUEUED or WORKING while in progress, then SUCCESS, FAILURE, TIMEOUT, CANCELLED, ... */
  status: string;
  /** Id of the first step that failed, e.g. "test"; null when none did. */
  failedStep: string | null;
  durationMs: number | null;
  logUrl: string | null;
  /** Each step's id and status, in order. Absent on events recorded before 2026-12-23. */
  steps?: BuildStep[];
  /** Cloud Build's reason for a failure (`failureInfo.detail`); null when it passed or gave none. */
  error?: string | null;
  /**
   * Fingerprint of the scraper image this release ships (ADR-021), from the `fingerprint`
   * step's output; absent while it runs, when it failed, and on releases before 2026-12-24.
   */
  scraperFingerprint?: string;
}

export interface BuildStep {
  id: string;
  status: string;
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
  /** Per bank/card config id. */
  results: Record<string, ScrapeConfigResult>;
  /** Set when the run failed before any config ran. */
  error?: string;
  /** What started the run; absent on events written before commands existed. */
  trigger?: 'http' | 'schedule' | 'manual';
  /** True from the first account's scrape until the run ends; absent once it ended, and on records before 2026-12-23. */
  running?: boolean;
  /** Accounts the run means to scrape, set while running: the dashboard gives up on it after 2 minutes each. */
  plannedAccounts?: number;
  /** Accounts left out as already up to date; absent when none, and on records before 2026-12-24. */
  skipped?: string[];
  /**
   * Set when the NAS ran an older scraper image than the newest release ships (ADR-021):
   * that release's commit. Absent when it was up to date or could not tell.
   */
  newerImage?: string;
}

/** A categorization run (ADR-013), written by the categorization functions when it ends. */
export interface CategorizeEventDetails {
  /** `manual`: "Categorize selected"; `scrape`: the job after a scrape. */
  trigger: 'manual' | 'scrape';
  /** Transactions the run looked at: the selection (less rows set manually, unless reset) or the uncategorized ones. */
  considered: number;
  /** Transactions whose category it wrote (changed); the others already had it. */
  categorized: number;
  /** Transactions by where their category came from: the map as it was, or the classifier in this run; absent on records before 2026-12-23 15:30. */
  fromMap?: number;
  fromAi?: number;
  /** Transactions whose name is ask-each-time (shown as "Needs category"); absent like fromMap. */
  needCategory?: number;
  /** The classifier used; null when every name was already in the map. */
  model: string | null;
  newNames: number;
  askEachTimeNames: number;
  /** Names the model failed on or skipped; their transactions wait for the next run. */
  failedNames: number;
  /** The first batch error, or why the whole run failed; null when none. */
  error: string | null;
  durationMs: number;
  /** True from the run's start until it ends; one still true long after was stopped. Absent on records written before 2026-12-23 12:00. */
  running?: boolean;
}

interface SystemEventBase {
  atIso: string;
  imageVersion: string | null;
  ok: boolean;
}

/** One stored event, as in Firestore (`system_events`). */
export type SystemEventDoc =
  | (SystemEventBase & { kind: 'build'; details: BuildEventDetails })
  | (SystemEventBase & { kind: 'container_start'; details: Record<string, never> })
  | (SystemEventBase & { kind: 'scrape'; details: ScrapeEventDetails })
  | (SystemEventBase & { kind: 'categorize'; details: CategorizeEventDetails });

/** An event as the dashboard receives it: the stored fields plus the document id. */
export type SystemEvent = SystemEventDoc & { id: string };

export interface SystemStatus {
  /** Latest container start: what runs on the NAS now. */
  running: { imageVersion: string | null; sinceIso: string } | null;
  lastSuccessfulScrapeIso: string | null;
}

/** Firestore collection of the history; admins' browsers read it live (firestore.rules). */
export const SYSTEM_EVENTS_COLLECTION = 'system_events';

/** Events per page in the Admin tab. */
export const PAGE_SIZE = 50;
