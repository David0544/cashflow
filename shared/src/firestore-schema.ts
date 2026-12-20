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

// Stored in `transactions/{txId}` using merge writes so AI fields survive re-scrapes.
export interface FirestoreTransactionDoc extends NormalizedTransaction {
  ai?: TransactionAiClassification;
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

export interface FirestoreMerchantRuleDoc {
  id: string;
  pattern: string;
  matchType: 'exact' | 'contains' | 'regex';
  category: TransactionCategory;
  subCategory: string;
  cadence: Exclude<TransactionCadence, 'unknown'>;
  enabled: boolean;
}

export interface FirestoreInsightDoc {
  id: string;
  kind: 'weekly_summary' | 'anomaly' | 'cashflow_forecast';
  title: string;
  summary: string;
  createdAtIso: string;
  periodKey: string;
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
}

export type FirestoreSystemEventDoc =
  | (SystemEventBase & { kind: 'build'; details: BuildEventDetails })
  | (SystemEventBase & { kind: 'container_start'; details: Record<string, never> })
  | (SystemEventBase & { kind: 'scrape'; details: ScrapeEventDetails });
