import { AccountBalanceSnapshot, NormalizedTransaction, TransactionStatus, TransactionDirection } from './types.js';
export type TransactionCadence = 'recurring' | 'one_off' | 'unknown';
export interface FirestoreAccountDoc extends AccountBalanceSnapshot {
    displayName?: string;
    currency: string;
    lastUpdatedIso: string;
}
export interface TransactionAiClassification {
    category: string;
    subCategory: string;
    cadence: TransactionCadence;
    confidence: number;
    model: string;
    classifiedAtIso: string;
}
export interface FirestoreTransactionDoc extends NormalizedTransaction {
    direction: TransactionDirection;
    status: TransactionStatus;
    ai?: TransactionAiClassification;
    updatedAtIso: string;
}
export interface FirestoreMerchantRuleDoc {
    id: string;
    pattern: string;
    matchType: 'exact' | 'contains' | 'regex';
    category: string;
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
