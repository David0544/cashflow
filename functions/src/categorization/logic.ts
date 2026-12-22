// Pure request parsing for the categorization functions. No Firebase imports; tested in
// logic.test.ts.
import { RequestError } from '../admin-access.js';
import { CATEGORIES, type Category, type SetCategoryRequest, type SetManualOnlyRequest } from './api.js';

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

/** Validates a setManualOnly request. */
export function parseSetManualOnly(data: unknown): SetManualOnlyRequest {
  const { transactionId, manualOnly, history } = (data ?? {}) as Record<string, unknown>;
  if (!isTransactionId(transactionId)) {
    invalid('transactionId is not a valid transaction.');
  }
  if (typeof manualOnly !== 'boolean') {
    invalid('manualOnly must be true or false.');
  }
  if (history !== 'all' && history !== 'fromNow') {
    invalid('history must be "all" or "fromNow".');
  }
  return { transactionId, manualOnly, history };
}
