// Pure request parsing for the categorization functions. No Firebase imports; tested in
// logic.test.ts.
import { RequestError } from '../admin-access.js';
import {
  CATEGORIES,
  MATCH_TYPES,
  MAX_ADJUST_EXAMPLES,
  MAX_ADJUST_MISMATCHES,
  MAX_AI_TRANSACTIONS,
  MAX_PATTERN_LENGTH,
  MAX_RULES,
  MAX_SUBCATEGORY_LENGTH,
  type Category,
  type CategoryRule,
  type ProposeRuleChangesRequest,
  type RuleExample,
  type RuleMismatch
} from './api.js';
import { buildRegex } from './rules.js';

const RULE_ID_PATTERN = /^[A-Za-z0-9_-]{1,40}$/;

function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
}

function invalid(message: string): never {
  throw new RequestError('invalid-argument', message);
}

/**
 * Validates an applyRules request: the whole rule set and the live version it started
 * from. Messages name a rule's position (1-based, as the Rules table lists them) so the
 * admin can find it.
 */
export function parseApplyRules(data: unknown): { rules: CategoryRule[]; baseVersion: number } {
  const { rules, baseVersion } = (data ?? {}) as { rules?: unknown; baseVersion?: unknown };
  if (typeof baseVersion !== 'number' || !Number.isInteger(baseVersion) || baseVersion < 0) {
    invalid('baseVersion must be a whole number.');
  }
  return { rules: parseRules(rules), baseVersion };
}

function parseRules(rules: unknown): CategoryRule[] {
  if (!Array.isArray(rules)) {
    invalid('rules must be a list.');
  }
  if (rules.length > MAX_RULES) {
    invalid(`At most ${MAX_RULES} rules.`);
  }
  const ids = new Set<string>();
  return rules.map((raw: unknown, index): CategoryRule => {
    const where = `Rule ${index + 1}`;
    const { id, pattern, matchType, category, subCategory, enabled } = (raw ?? {}) as Record<string, unknown>;
    if (typeof id !== 'string' || !RULE_ID_PATTERN.test(id)) {
      invalid(`${where} has an invalid id.`);
    }
    if (ids.has(id)) {
      invalid(`${where} repeats the id of another rule.`);
    }
    ids.add(id);
    if (typeof pattern !== 'string' || pattern.trim() === '' || pattern.length > MAX_PATTERN_LENGTH) {
      invalid(`${where}: the pattern must be 1-${MAX_PATTERN_LENGTH} characters.`);
    }
    if (typeof matchType !== 'string' || !(MATCH_TYPES as readonly string[]).includes(matchType)) {
      invalid(`${where}: unknown match type.`);
    }
    if (matchType === 'regex' && buildRegex(pattern) === null) {
      invalid(`${where}: "${pattern}" is not a valid regular expression.`);
    }
    if (!isCategory(category)) {
      invalid(`${where}: unknown category.`);
    }
    const sub = typeof subCategory === 'string' ? subCategory.trim() : '';
    if (subCategory != null && typeof subCategory !== 'string') {
      invalid(`${where}: the subcategory must be text.`);
    }
    if (sub.length > MAX_SUBCATEGORY_LENGTH) {
      invalid(`${where}: the subcategory can be at most ${MAX_SUBCATEGORY_LENGTH} characters.`);
    }
    if (typeof enabled !== 'boolean') {
      invalid(`${where}: enabled must be true or false.`);
    }
    return {
      id,
      pattern: pattern.trim(),
      matchType: matchType as CategoryRule['matchType'],
      category,
      subCategory: sub === '' ? null : sub,
      enabled
    };
  });
}

/** Validates a setManualCategory request. */
export function parseSetManualCategory(data: unknown): { transactionId: string; category: Category | null } {
  const { transactionId, category } = (data ?? {}) as { transactionId?: unknown; category?: unknown };
  if (!isTransactionId(transactionId)) {
    invalid('transactionId is not a valid transaction.');
  }
  if (category !== null && !isCategory(category)) {
    invalid('Unknown category.');
  }
  return { transactionId, category };
}

/**
 * The manual category to store for a choice, or null to remove it: choosing the AI's own
 * answer means "back to the AI", not a confirmation (ADR-012).
 */
export function manualCategoryFor(chosen: Category | null, aiCategory: Category | undefined): Category | null {
  return chosen === null || chosen === aiCategory ? null : chosen;
}

function isTransactionId(value: unknown): value is string {
  return typeof value === 'string' && value !== '' && value.length <= 200 && !value.includes('/');
}

/** Validates a categorizeWithAi request: 1 to MAX_AI_TRANSACTIONS ids, repeats dropped. */
export function parseCategorizeWithAi(data: unknown): string[] {
  const ids = (data as { transactionIds?: unknown } | null | undefined)?.transactionIds;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_AI_TRANSACTIONS) {
    invalid(`Send 1 to ${MAX_AI_TRANSACTIONS} transaction ids.`);
  }
  if (!ids.every(isTransactionId)) {
    invalid('A transaction id is not valid.');
  }
  return [...new Set(ids)];
}

const isText = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim() !== '' && value.length <= max;
const isRuleRef = (value: unknown): value is string | null => value === null || (typeof value === 'string' && RULE_ID_PATTERN.test(value));

/** Validates a proposeRuleChanges request: the table's rules, the mismatches and the examples. */
export function parseProposeRuleChanges(data: unknown): ProposeRuleChangesRequest {
  const { rules, mismatches, examples } = (data ?? {}) as { rules?: unknown; mismatches?: unknown; examples?: unknown };
  if (!Array.isArray(mismatches) || mismatches.length === 0 || mismatches.length > MAX_ADJUST_MISMATCHES) {
    invalid(`Send 1 to ${MAX_ADJUST_MISMATCHES} mismatches.`);
  }
  if (!Array.isArray(examples) || examples.length > MAX_ADJUST_EXAMPLES) {
    invalid(`Send at most ${MAX_ADJUST_EXAMPLES} examples.`);
  }
  const parsedMismatches = mismatches.map((raw: unknown): RuleMismatch => {
    const { description, label, labelSource, count, ruleId } = (raw ?? {}) as Record<string, unknown>;
    if (!isText(description, 500) || !isCategory(label) || (labelSource !== 'manual' && labelSource !== 'ai')) {
      invalid('A mismatch is not valid.');
    }
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || !isRuleRef(ruleId)) {
      invalid('A mismatch is not valid.');
    }
    return { description, label, labelSource, count, ruleId };
  });
  const parsedExamples = examples.map((raw: unknown): RuleExample => {
    const { ruleId, description, label } = (raw ?? {}) as Record<string, unknown>;
    if (typeof ruleId !== 'string' || !RULE_ID_PATTERN.test(ruleId) || !isText(description, 500) || !isCategory(label)) {
      invalid('An example is not valid.');
    }
    return { ruleId, description, label };
  });
  return { rules: parseRules(rules), mismatches: parsedMismatches, examples: parsedExamples };
}
