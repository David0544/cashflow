import { NormalizedTransaction, RawScrapedTransaction } from './types.js';
export declare function buildTransactionId(accountId: string, tx: Pick<RawScrapedTransaction, 'identifier' | 'date' | 'chargedAmount' | 'description'>): string;
export declare function normalizeTransaction(accountId: string, companyId: string, raw: RawScrapedTransaction): NormalizedTransaction;
