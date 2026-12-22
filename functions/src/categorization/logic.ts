// Pure request parsing for the categorization functions. No Firebase imports; tested in
// logic.test.ts.
import { RequestError } from '../admin-access.js';
import { CATEGORIES, MAX_SELECTED, type Category, type CategorizeSelectedRequest, type SetCategoryRequest, type SetAskEachTimeRequest } from './api.js';

function invalid(message: string): never {
  throw new RequestError('invalid-argument', message);
}

function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

function isTransactionId(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= 200 && !value.includes('/');
}

/** Validates a setCategory request. */
export function parseSetCategory(data: unknown): SetCategoryRequest {
  const { transactionId, category } = (data ?? {}) as Record<string, unknown>;
  if (!isTransactionId(transactionId)) {
    invalid('transactionId is not a valid transaction.');
  }
  if (!isCategory(category)) {
    invalid('Unknown category.');
  }
  return { transactionId, category };
}

/** Validates a setAskEachTime request. */
export function parseSetAskEachTime(data: unknown): SetAskEachTimeRequest {
  const { transactionId, askEachTime, history } = (data ?? {}) as Record<string, unknown>;
  if (!isTransactionId(transactionId)) {
    invalid('transactionId is not a valid transaction.');
  }
  if (typeof askEachTime !== 'boolean') {
    invalid('askEachTime must be true or false.');
  }
  if (history !== 'all' && history !== 'fromNow') {
    invalid('history must be "all" or "fromNow".');
  }
  return { transactionId, askEachTime, history };
}

/** Validates a categorizeSelected request: 1 to MAX_SELECTED ids, repeats dropped. */
export function parseCategorizeSelected(data: unknown): CategorizeSelectedRequest {
  const ids = (data as { transactionIds?: unknown } | null | undefined)?.transactionIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_SELECTED) {
    invalid(`Select 1 to ${MAX_SELECTED} transactions.`);
  }
  if (!ids.every(isTransactionId)) {
    invalid('A transaction id is not valid.');
  }
  return { transactionIds: [...new Set(ids)] };
}
