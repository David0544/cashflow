import { createHash } from 'node:crypto';
import {
  NormalizedTransaction,
  RawScrapedTransaction,
  TransactionDirection,
  TransactionStatus
} from './types.js';

export class InvalidTransactionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidTransactionError';
  }
}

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

// Firestore document IDs cannot contain '/', and some banks format account numbers with it.
export function buildAccountDocId(configId: string, accountNumber: string): string {
  return `${configId}_${accountNumber}`.replace(/\//g, '_');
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

// Source-independent sign (negative = money out) so amounts can be summed across accounts.
export function toSignedAmount(chargedAmount: number, direction: TransactionDirection): number {
  const magnitude = Math.abs(chargedAmount);
  if (direction === 'debit') {
    return -magnitude;
  }
  return direction === 'credit' ? magnitude : 0;
}

// Some sources report symbols or local names instead of ISO codes (Visa Cal sends '₪' and
// '$'); amounts are summed per currency, so every spelling must map to one code.
const CURRENCY_ALIASES: Record<string, string> = {
  '₪': 'ILS',
  NIS: 'ILS',
  'ש"ח': 'ILS',
  '$': 'USD',
  '€': 'EUR',
  '£': 'GBP'
};

export function normalizeCurrency(currency: string | undefined): string {
  const code = currency?.trim().toUpperCase() || 'ILS';
  return CURRENCY_ALIASES[code] ?? code;
}

/**
 * Deterministic ID so re-scrapes update in place instead of duplicating docs.
 * - With an identifier: identifier + date. Some sources reuse an identifier across
 *   installments (Isracard/Amex), but the scraper shifts each installment's date by a month.
 *   Amount is excluded so a pending estimate settling to its final amount keeps its ID.
 * - Without one: date + amount + description.
 * `occurrence` separates transactions sharing the same key within one scrape.
 * Parts are JSON-encoded so free text cannot mimic a delimiter or another part.
 */
export function buildTransactionId(
  accountId: string,
  tx: Pick<RawScrapedTransaction, 'identifier' | 'date' | 'chargedAmount' | 'description'>,
  occurrence = 0
): string {
  const isoDate = toIsoDate(tx.date) ?? String(tx.date).trim();
  const identifier = tx.identifier === undefined ? '' : String(tx.identifier).trim();
  const keyParts =
    identifier !== ''
      ? [accountId, 'id', identifier, isoDate, occurrence]
      : [
          accountId,
          'tx',
          isoDate,
          sanitizeFiniteNumber(tx.chargedAmount),
          cleanMerchantText(tx.description),
          occurrence
        ];

  return createHash('sha256').update(JSON.stringify(keyParts)).digest('hex').slice(0, 24);
}

// `invertSign` marks sources that report money out as positive.
export function normalizeTransaction(
  accountId: string,
  companyId: string,
  raw: RawScrapedTransaction,
  invertSign = false,
  occurrence = 0
): NormalizedTransaction {
  const isoDate = toIsoDate(raw.date);
  if (isoDate === null) {
    throw new InvalidTransactionError(`Invalid transaction date: ${JSON.stringify(raw.date)}`);
  }

  const chargedAmount = sanitizeFiniteNumber(raw.chargedAmount);
  const originalCurrency = normalizeCurrency(raw.originalCurrency);
  const type = raw.type?.trim() || 'normal';
  const direction = inferTransactionDirection({ chargedAmount, type }, { invertSign });

  return {
    id: buildTransactionId(accountId, raw, occurrence),
    accountId,
    companyId,
    date: isoDate,
    processedDate: toIsoDate(raw.processedDate),
    originalAmount: sanitizeFiniteNumber(raw.originalAmount),
    originalCurrency,
    chargedAmount,
    // Israeli sources bill in ILS unless they say otherwise; originalCurrency is the
    // purchase currency, not the billing one, so it is not a valid fallback.
    chargedCurrency: normalizeCurrency(raw.chargedCurrency),
    description: cleanMerchantText(raw.description),
    memo: raw.memo ? cleanMerchantText(raw.memo) : '',
    status: normalizeStatus(raw.status),
    type,
    direction,
    signedAmount: toSignedAmount(chargedAmount, direction)
  };
}

export interface SkippedTransaction {
  raw: RawScrapedTransaction;
  reason: string;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Total order over everything the ID key ignores, so occurrence numbers don't depend on
// the order the source returned rows in. Completed rows come first: when a pending
// sibling disappears or gains an identifier, the completed ones keep their IDs.
function compareSameKey(a: NormalizedTransaction, b: NormalizedTransaction): number {
  return (
    compareText(a.status === 'completed' ? '0' : '1', b.status === 'completed' ? '0' : '1') ||
    compareText(a.description, b.description) ||
    compareText(a.memo, b.memo) ||
    compareText(a.processedDate ?? '', b.processedDate ?? '') ||
    a.chargedAmount - b.chargedAmount ||
    a.originalAmount - b.originalAmount ||
    compareText(a.type, b.type)
  );
}

/**
 * Normalizes one account's scrape batch. Transactions sharing an ID key are ordered
 * deterministically and numbered, so each keeps the same ID across runs.
 */
export function normalizeTransactions(
  accountId: string,
  companyId: string,
  raws: RawScrapedTransaction[],
  invertSign = false
): { transactions: NormalizedTransaction[]; skipped: SkippedTransaction[] } {
  const groups = new Map<string, { raw: RawScrapedTransaction; tx: NormalizedTransaction }[]>();
  const skipped: SkippedTransaction[] = [];

  for (const raw of raws) {
    if (toIsoDate(raw.date) === null) {
      skipped.push({ raw, reason: `Invalid transaction date: ${JSON.stringify(raw.date)}` });
      continue;
    }
    const tx = normalizeTransaction(accountId, companyId, raw, invertSign);
    const group = groups.get(tx.id);
    if (group) {
      group.push({ raw, tx });
    } else {
      groups.set(tx.id, [{ raw, tx }]);
    }
  }

  const transactions: NormalizedTransaction[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => compareSameKey(a.tx, b.tx));
    group.forEach(({ raw, tx }, occurrence) => {
      transactions.push(
        occurrence === 0 ? tx : { ...tx, id: buildTransactionId(accountId, raw, occurrence) }
      );
    });
  }

  return { transactions, skipped };
}
