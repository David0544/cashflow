import { createHash } from 'node:crypto';
import {
  NormalizedTransaction,
  RawScrapedTransaction,
  TransactionDirection,
  TransactionStatus
} from './types.js';

function toIsoDate(value: string | Date | undefined): string | null {
  if (!value) {
    return null;
  }
  const normalizedInput = typeof value === 'string' ? value.trim() : value;
  if (normalizedInput === '') {
    return null;
  }
  const parsed =
    normalizedInput instanceof Date ? normalizedInput : new Date(normalizedInput);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

function normalizeStatus(rawStatus?: string): TransactionStatus {
  // Scrapers vary status casing/labels; default to completed when finalized.
  return rawStatus?.trim().toLowerCase() === 'pending' ? 'pending' : 'completed';
}

function cleanMerchantText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function sanitizeFiniteNumber(value: number, fallback = 0): number {
  return Number.isFinite(value) ? value : fallback;
}

// Defaults to negative = debit and positive = credit; override when a source flips signs.
export function inferTransactionDirection(
  tx: Pick<NormalizedTransaction, 'chargedAmount' | 'type'>,
  options?: { invertSign?: boolean }
): TransactionDirection {
  const normalizedType = tx.type.trim().toLowerCase();
  if (normalizedType === 'refund' || normalizedType === 'credit' || normalizedType === 'income') {
    return 'credit';
  }

  const amount = options?.invertSign ? -tx.chargedAmount : tx.chargedAmount;
  if (amount < 0) {
    return 'debit';
  }
  if (amount > 0) {
    return 'credit';
  }
  return 'neutral';
}

// Deterministic ID prevents duplicate docs and re-running AI classification on re-scrapes.
export function buildTransactionId(
  accountId: string,
  tx: Pick<RawScrapedTransaction, 'identifier' | 'date' | 'chargedAmount' | 'description'>
): string {
  const isoDate = toIsoDate(tx.date) ?? String(tx.date).trim();
  const description = cleanMerchantText(tx.description);
  const amount = sanitizeFiniteNumber(tx.chargedAmount);
  const rawKey =
    tx.identifier !== undefined && String(tx.identifier).trim() !== ''
      ? `${accountId}:${String(tx.identifier).trim()}`
      : `${accountId}:${isoDate}:${amount}:${description}`;

  return createHash('sha256').update(rawKey).digest('hex').slice(0, 24);
}

export function normalizeTransaction(
  accountId: string,
  companyId: string,
  raw: RawScrapedTransaction
): NormalizedTransaction {
  const isoDate = toIsoDate(raw.date) ?? new Date(0).toISOString();
  const description = cleanMerchantText(raw.description);
  const currency = raw.originalCurrency?.trim().toUpperCase() || 'ILS';

  return {
    id: buildTransactionId(accountId, raw),
    accountId,
    companyId,
    date: isoDate,
    processedDate: toIsoDate(raw.processedDate),
    originalAmount: sanitizeFiniteNumber(raw.originalAmount),
    originalCurrency: currency,
    chargedAmount: sanitizeFiniteNumber(raw.chargedAmount),
    description,
    memo: raw.memo ? cleanMerchantText(raw.memo) : '',
    status: normalizeStatus(raw.status),
    type: raw.type?.trim() || 'normal'
  };
}
