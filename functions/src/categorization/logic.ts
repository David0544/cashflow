// Pure request parsing and run records for the categorization functions. No Firebase
// imports; tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import type { CategorizeEventDetails, SystemEventDoc } from '../system/api.js';
import { isCategoryId } from './categories.js';
import { normalizeName, tidyMemoText } from './names.js';
import type { RuleChange, RuleEdit, RuleScope } from './rules.js';
import { MAX_MEMO_RULES, MAX_MEMO_TEXT, MAX_RULE_AMOUNT, MAX_RULE_EDITS, MAX_SELECTED, type Category, type MemoRule, type EditRulesRequest, type CategorizeResponse, type CategorizeSelectedRequest, type ResetCategoryRequest, type SetCategoryRequest } from './api.js';

function invalid(message: string): never {
  throw new RequestError('invalid-argument', message);
}

// Only the shape: whether the list holds the category is checked against it (listedSubCategory, ADR-019).
const isCategory = isCategoryId;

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

const SCOPES: readonly RuleScope[] = ['future', 'selected', 'history'];
/** Longest subcategory label kept; the AI's are a word or two. */
const MAX_SUBCATEGORY = 60;

/** A subcategory value: trimmed text of at most MAX_SUBCATEGORY characters, or null for none. */
function parseSubCategory(sub: unknown): string | null {
  if (sub !== null && sub !== undefined && (typeof sub !== 'string' || sub.trim().length > MAX_SUBCATEGORY)) {
    invalid(`A subcategory is text of at most ${MAX_SUBCATEGORY} characters.`);
  }
  return typeof sub === 'string' && sub.trim() !== '' ? sub.trim() : null;
}

/** A condition's amount bound: absent (null too) or a number within MAX_RULE_AMOUNT. */
function parseRuleAmount(value: unknown): number | undefined {
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > MAX_RULE_AMOUNT) {
    invalid(`A condition's amount is a number up to ${MAX_RULE_AMOUNT} either way.`);
  }
  return value;
}

/**
 * A name's conditions (ADR-018, ADR-022): at most MAX_MEMO_RULES, each with memo text, an
 * amount range or both, and a category. Absent bounds are left out of the stored rule.
 */
function parseMemoRules(value: unknown): MemoRule[] {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.length > MAX_MEMO_RULES) {
    invalid(`A name holds at most ${MAX_MEMO_RULES} conditions.`);
  }
  return value.map((item: unknown) => {
    const { contains, category, subCategory, minAmount, maxAmount } = (item ?? {}) as Record<string, unknown>;
    // Stored as typed (tidied); matching ignores case anyway.
    const text = typeof contains === 'string' ? tidyMemoText(contains) : '';
    if (text.length > MAX_MEMO_TEXT) {
      invalid(`A condition's memo text (all its comma-separated texts) is at most ${MAX_MEMO_TEXT} characters.`);
    }
    const min = parseRuleAmount(minAmount);
    const max = parseRuleAmount(maxAmount);
    if (text === '' && min === undefined && max === undefined) {
      invalid('A condition needs memo text, an amount, or both.');
    }
    if (min !== undefined && max !== undefined && min > max) {
      invalid("A condition's amount range starts above its end.");
    }
    if (!isCategory(category)) {
      invalid('A condition needs a known category.');
    }
    // Firestore refuses undefined: an open bound is left out.
    return {
      contains: text,
      ...(min !== undefined && { minAmount: min }),
      ...(max !== undefined && { maxAmount: max }),
      category,
      subCategory: parseSubCategory(subCategory)
    };
  });
}

function parseChange(value: unknown): RuleChange {
  const change = (value ?? {}) as Record<string, unknown>;
  if (change.remove === true) {
    return { remove: true };
  }
  const memoRules = parseMemoRules(change.memoRules);
  const memo = memoRules.length > 0 ? { memoRules } : {};
  if (change.askEachTime === true) {
    return { askEachTime: true, ...memo };
  }
  if (!isCategory(change.category)) {
    invalid('A rule needs a known category, ask each time, or remove.');
  }
  return { category: change.category, subCategory: parseSubCategory(change.subCategory), ...memo };
}

function parseEdit(value: unknown): RuleEdit {
  const { name, change, scope, overrideManual } = (value ?? {}) as Record<string, unknown>;
  // Names are map keys: normalized as categorization looks them up, never empty.
  if (typeof name !== 'string' || name === '' || name.length > 500 || normalizeName(name) !== name) {
    invalid('A rule name is not a normalized description.');
  }
  if (!SCOPES.includes(scope as RuleScope)) {
    invalid('A rule scope is future, selected or history.');
  }
  if (typeof overrideManual !== 'boolean') {
    invalid('overrideManual must be true or false.');
  }
  return { name, change: parseChange(change), scope: scope as RuleScope, overrideManual };
}

/** Validates an editRules request: 1 to MAX_RULE_EDITS edits of distinct names, and the selected ids. */
export function parseEditRules(data: unknown): EditRulesRequest {
  const { edits, transactionIds } = (data ?? {}) as Record<string, unknown>;
  if (!Array.isArray(edits) || edits.length === 0 || edits.length > MAX_RULE_EDITS) {
    invalid(`Change 1 to ${MAX_RULE_EDITS} rules.`);
  }
  const parsed = edits.map(parseEdit);
  if (new Set(parsed.map((edit) => edit.name)).size !== parsed.length) {
    invalid('Each name can be changed once.');
  }
  // Only edits limited to the selection need it; an empty list is fine otherwise.
  const ids = parsed.some((edit) => edit.scope === 'selected') ? parseIds(transactionIds) : [];
  return { edits: parsed, transactionIds: ids };
}

/** Validates a resetCategory request: the selected ids. */
export function parseResetCategory(data: unknown): ResetCategoryRequest {
  return { transactionIds: parseIds(((data ?? {}) as Record<string, unknown>).transactionIds) };
}

/** Validates a setCategory request: the selected ids, a known category, and a sub-category or none. */
export function parseSetCategory(data: unknown): SetCategoryRequest {
  const { transactionIds, category, subCategory } = (data ?? {}) as Record<string, unknown>;
  const ids = parseIds(transactionIds);
  if (!isCategory(category)) {
    invalid('Unknown category.');
  }
  if (subCategory !== undefined && subCategory !== null && (typeof subCategory !== 'string' || subCategory.length > 100)) {
    invalid('A sub-category is text of at most 100 characters.');
  }
  // Whether the category lists it is checked against the list (categories.ts).
  return { transactionIds: ids, category, subCategory: typeof subCategory === 'string' && subCategory.trim() !== '' ? subCategory : null };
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
 * Whether a write to `system_events` ends a scrape that may have brought new transactions:
 * the record became a finished scrape (created finished, or a running one given its
 * result) and at least one account succeeded. Rewrites of a finished record, running
 * records, failed scrapes and every other kind of event start nothing.
 */
export function endsScrapeWithData(before: SystemEventDoc | undefined, after: SystemEventDoc | undefined): boolean {
  if (after?.kind !== 'scrape' || after.details.running) {
    return false;
  }
  const wasFinished = before?.kind === 'scrape' && !before.details.running;
  return !wasFinished && Object.values(after.details.results).some((result) => result.status === 'ok');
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
