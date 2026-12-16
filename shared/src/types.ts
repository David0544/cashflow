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
  chargedCurrency?: string;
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
  // Currency of chargedAmount/signedAmount; cards may bill foreign purchases in USD/EUR.
  chargedCurrency: string;
  description: string;
  memo: string;
  status: TransactionStatus;
  type: string;
  direction: TransactionDirection;
  // Negative = money out, regardless of the source's sign convention. Aggregate per chargedCurrency.
  signedAmount: number;
}

export interface AccountBalanceSnapshot {
  id: string;
  configId: string;
  companyId: string;
  accountNumber: string;
  balance: number | null;
}