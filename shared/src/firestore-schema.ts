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
