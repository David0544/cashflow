// Pure rules for Adjust (ADR-012): checking the operations a model proposes against the
// rule table, and applying them. Import-free apart from types and the rule engine, so the
// dashboard applies them with the same code the function validates them with.
import {
  CATEGORIES,
  MATCH_TYPES,
  MAX_PATTERN_LENGTH,
  MAX_SUBCATEGORY_LENGTH,
  type Category,
  type CategoryRule,
  type MatchType,
  type RuleOperation
} from './api.js';
import { buildRegex } from './rules.js';

/** An operation as the model writes it: one flat shape, every field optional but action. */
export interface RawRuleOperation {
  action: string;
  ruleId?: string | null;
  pattern?: string | null;
  matchType?: string | null;
  category?: string | null;
  subCategory?: string | null;
  reason?: string | null;
}

const isCategory = (value: unknown): value is Category => typeof value === 'string' && (CATEGORIES as readonly string[]).includes(value);
const isMatchType = (value: unknown): value is MatchType => typeof value === 'string' && (MATCH_TYPES as readonly string[]).includes(value);

function validPattern(pattern: string | null | undefined, matchType: MatchType): string | null {
  const trimmed = pattern?.trim() ?? '';
  if (trimmed === '' || trimmed.length > MAX_PATTERN_LENGTH) {
    return null;
  }
  return matchType === 'regex' && buildRegex(trimmed) === null ? null : trimmed;
}

function cleanSubCategory(value: string | null | undefined): string | null {
  const trimmed = value?.trim().slice(0, MAX_SUBCATEGORY_LENGTH) ?? '';
  return trimmed === '' ? null : trimmed;
}

/**
 * Keeps the operations that make sense for these rules and types them; counts the rest.
 * Dropped: unknown actions, categories or match types; empty or invalid patterns; change
 * or delete of a rule that does not exist; a second operation on the same rule.
 */
export function normalizeOperations(raw: readonly RawRuleOperation[], rules: readonly CategoryRule[]): { operations: RuleOperation[]; dropped: number } {
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  const touched = new Set<string>();
  const operations: RuleOperation[] = [];
  for (const op of raw) {
    const reason = op.reason?.trim() || 'No reason given';
    if (op.action === 'add') {
      const matchType = isMatchType(op.matchType) ? op.matchType : 'contains';
      const pattern = validPattern(op.pattern, matchType);
      if (pattern && isCategory(op.category)) {
        operations.push({ action: 'add', pattern, matchType, category: op.category, subCategory: cleanSubCategory(op.subCategory), reason });
      }
      continue;
    }
    const rule = op.ruleId ? byId.get(op.ruleId) : undefined;
    if (!rule || touched.has(rule.id)) {
      continue;
    }
    if (op.action === 'delete') {
      touched.add(rule.id);
      operations.push({ action: 'delete', ruleId: rule.id, reason });
    } else if (op.action === 'change') {
      const matchType = op.matchType == null ? undefined : isMatchType(op.matchType) ? op.matchType : null;
      const category = op.category == null ? undefined : isCategory(op.category) ? op.category : null;
      const pattern = op.pattern == null ? undefined : validPattern(op.pattern, matchType ?? rule.matchType);
      // A changed match type must still fit the (possibly unchanged) pattern, e.g. a regex.
      const patternOk = pattern !== null && (pattern !== undefined || validPattern(rule.pattern, matchType ?? rule.matchType) !== null);
      if (matchType === null || category === null || !patternOk) {
        continue;
      }
      const change: RuleOperation = { action: 'change', ruleId: rule.id, reason };
      if (pattern !== undefined) change.pattern = pattern;
      if (matchType !== undefined) change.matchType = matchType;
      if (category !== undefined) change.category = category;
      // The model fills every field, so null means keep; a change cannot clear a sub-category.
      if (cleanSubCategory(op.subCategory) !== null) change.subCategory = cleanSubCategory(op.subCategory);
      if (Object.keys(change).length > 3) {
        touched.add(rule.id);
        operations.push(change);
      }
    }
  }
  return { operations, dropped: raw.length - operations.length };
}

export interface AppliedOperations {
  rules: CategoryRule[];
  /** Reason per added or changed rule id, for highlighting the table. */
  added: Map<string, string>;
  changed: Map<string, string>;
  /** Rules removed, with the reason. */
  deleted: { rule: CategoryRule; reason: string }[];
}

/** Applies operations to the table: changes in place, deletions removed, additions at the end. */
export function applyOperations(rules: readonly CategoryRule[], operations: readonly RuleOperation[], newId: (taken: readonly CategoryRule[]) => string): AppliedOperations {
  let next = [...rules];
  const result: AppliedOperations = { rules: next, added: new Map(), changed: new Map(), deleted: [] };
  for (const op of operations) {
    if (op.action === 'add') {
      const rule: CategoryRule = { id: newId(next), pattern: op.pattern, matchType: op.matchType, category: op.category, subCategory: op.subCategory, enabled: true };
      next = [...next, rule];
      result.added.set(rule.id, op.reason);
    } else if (op.action === 'delete') {
      const rule = next.find((candidate) => candidate.id === op.ruleId);
      if (rule) {
        next = next.filter((candidate) => candidate.id !== op.ruleId);
        result.deleted.push({ rule, reason: op.reason });
      }
    } else {
      const { action: _action, ruleId, reason, ...fields } = op;
      next = next.map((rule) => (rule.id === ruleId ? { ...rule, ...fields } : rule));
      result.changed.set(ruleId, reason);
    }
  }
  result.rules = next;
  return result;
}
