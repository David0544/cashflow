// Pure request parsing and run records for the categorization functions. No Firebase
// imports; tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import type { CategorizeEventDetails, SystemEventDoc } from '../system/api.js';
import { CATEGORIES, MAX_SELECTED, type Category, type CategorizeResponse, type CategorizeSelectedRequest, type ResetCategoryRequest, type SetCategoryRequest } from './api.js';

function invalid(message: string): never {
  throw new RequestError('invalid-argument', message);
}

function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

function isTransactionId(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= 200 && !value.includes('/');
}

/** Validates selected transaction ids: 1 to MAX_SELECTED, repeats dropped. */
function parseIds(ids: unknown): string[] {
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_SELECTED) {
    invalid(`Select 1 to ${MAX_SELECTED} transactions.`);
  }
  if (!ids.every(isTransactionId)) {
    invalid('A transaction id is not valid.');
  }
  return [...new Set(ids)];
}

/** Validates a resetCategory request: the selected ids. */
export function parseResetCategory(data: unknown): ResetCategoryRequest {
  return { transactionIds: parseIds(((data ?? {}) as Record<string, unknown>).transactionIds) };
}

/** Validates a setCategory request: the selected ids and a known category. */
export function parseSetCategory(data: unknown): SetCategoryRequest {
  const { transactionIds, category } = (data ?? {}) as Record<string, unknown>;
  const ids = parseIds(transactionIds);
  if (!isCategory(category)) {
    invalid('Unknown category.');
  }
  return { transactionIds: ids, category };
}

/** Validates a categorizeSelected request: 1 to MAX_SELECTED ids, repeats dropped. */
export function parseCategorizeSelected(data: unknown): CategorizeSelectedRequest {
  const { transactionIds, resetManual } = (data ?? {}) as Record<string, unknown>;
  const ids = parseIds(transactionIds);
  if (typeof resetManual !== 'boolean') {
    invalid('resetManual must be true or false.');
  }
  return { transactionIds: ids, resetManual };
}

export interface CategorizeRun {
  trigger: CategorizeEventDetails['trigger'];
  startedMs: number;
  finishedMs: number;
  considered: number;
  /** Absent when the run failed as a whole. */
  response?: CategorizeResponse;
  /** One message per failed classifier call. */
  errors: readonly string[];
  /** Why the run failed as a whole (it threw); absent when it finished. */
  failure?: string;
}

/**
 * The record written when a run starts, so a run that never ends (stopped at the function
 * timeout) still shows in the System tab. categorizeEvent's record replaces it.
 */
export function categorizeStartEvent(trigger: CategorizeRun['trigger'], startedMs: number): SystemEventDoc {
  return {
    kind: 'categorize',
    atIso: new Date(startedMs).toISOString(),
    imageVersion: null,
    ok: false,
    details: {
      trigger,
      considered: 0,
      categorized: 0,
      fromMap: 0,
      fromAi: 0,
      needCategory: 0,
      model: null,
      newNames: 0,
      askEachTimeNames: 0,
      failedNames: 0,
      error: null,
      durationMs: 0,
      running: true
    }
  };
}

/**
 * The `system_events` record of a finished categorization run, for the System tab. It
 * passed when it finished and every name got an answer; failed names wait for the next run.
 */
export function categorizeEvent(run: CategorizeRun): SystemEventDoc {
  const response: CategorizeResponse = run.response ?? {
    model: null,
    categorized: 0,
    fromMap: 0,
    fromAi: 0,
    needCategory: 0,
    newNames: 0,
    askEachTimeNames: 0,
    failedNames: 0
  };
  return {
    kind: 'categorize',
    atIso: new Date(run.finishedMs).toISOString(),
    // The functions are not built from a known commit the way the scraper image is.
    imageVersion: null,
    ok: run.failure === undefined && response.failedNames === 0,
    details: {
      trigger: run.trigger,
      considered: run.considered,
      ...response,
      error: run.failure ?? run.errors[0] ?? null,
      durationMs: run.finishedMs - run.startedMs,
      running: false
    }
  };
}
