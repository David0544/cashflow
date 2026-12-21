// Contract of the system history functions, shared with the dashboard (dashboard/src/admin
// imports it). The event shapes mirror FirestoreSystemEventDoc in shared/src/firestore-schema.ts,
// which the scraper writes; functions cannot import the shared package, so keep both in step.

export type SystemEventKind = 'build' | 'container_start' | 'scrape';

export interface BuildEventDetails {
  buildId: string;
  /** Cloud Build's final status: SUCCESS, FAILURE, TIMEOUT, CANCELLED, ... */
  status: string;
  /** Id of the first step that failed, e.g. "test"; null when none did. */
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

export interface ListSystemEventsRequest {
  /** Return only events older than this (atIso of the last event already shown). */
  before?: string;
}

export interface ListSystemEventsResponse {
  events: SystemEvent[];
  /** True when older events exist beyond this page. */
  hasMore: boolean;
  status: SystemStatus;
}

export const SYSTEM_FUNCTIONS = {
  list: 'listSystemEvents'
} as const;
