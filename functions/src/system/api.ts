// Shape of the system history, shared with the dashboard (dashboard/src/admin imports it),
// which reads the collection directly under firestore.rules. The event shapes mirror
// FirestoreSystemEventDoc in shared/src/firestore-schema.ts, which the scraper writes;
// functions cannot import the shared package, so keep both in step.

export type SystemEventKind = 'build' | 'container_start' | 'scrape';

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
  | (SystemEventBase & { kind: 'scrape'; details: ScrapeEventDetails });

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
