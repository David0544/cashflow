import { NormalizedTransaction, RawScrapedTransaction, TransactionDirection } from './types.js';
export declare function inferTransactionDirection(tx: Pick<NormalizedTransaction, 'chargedAmount' | 'type'>, options?: {
    invertSign?: boolean;
}): TransactionDirection;
export declare function buildTransactionId(accountId: string, tx: Pick<RawScrapedTransaction, 'identifier' | 'date' | 'chargedAmount' | 'description'>): string;
export declare function normalizeTransaction(accountId: string, companyId: string, raw: RawScrapedTransaction): NormalizedTransaction;
