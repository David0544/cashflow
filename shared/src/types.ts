export type TransactionStatus = 'pending' | 'completed';
export type TransactionDirection = 'debit' | 'credit' | 'neutral';

// Raw shape subset mapped from Israeli bank/card scraper output.
export interface RawScrapedTransaction {
  identifier?: string | number;
  date: string | Date;
  processedDate?: string | Date;
  originalAmount: number;
  originalCurrency?: string;
  chargedAmount: number;
  description: string;
  memo?: string;
  status?: string;
  type?: string;
}

export interface NormalizedTransaction {
  id: string;
  accountId: string;
  companyId: string;
  date: string;
  processedDate: string | null;
  originalAmount: number;
  originalCurrency: string;
  chargedAmount: number;
  description: string;
  memo: string;
  status: TransactionStatus;
  type: string;
}

export interface AccountBalanceSnapshot {
  id: string;
  configId: string;
  companyId: string;
  accountNumber: string;
  balance: number | null;
}