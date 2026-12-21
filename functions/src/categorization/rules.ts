// The rule engine (ADR-012): matching descriptions against rules and deriving the shown
// category by precedence manual > rule > AI. Pure and import-free apart from types, so
// the dashboard runs the same code for its instant previews.
import type { Category, CategoryRule, Classification, ManualCategory } from './api.js';

/** Lowercase, trimmed, whitespace collapsed: rules and descriptions compare in this form. */
export function normalizeDescription(text: string): string {
  return text.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Rules ready for matching: enabled only, patterns normalized, regexes built once. */
export interface CompiledRules {
  exact: Map<string, CategoryRule>;
  /** Longest pattern first, so the most specific one wins. */
  contains: { pattern: string; rule: CategoryRule }[];
  regex: { pattern: RegExp; rule: CategoryRule }[];
}

/** Builds a regex for a rule; null when the pattern is not a valid one. */
export function buildRegex(pattern: string): RegExp | null {
  try {
    return new RegExp(pattern, 'iu');
  } catch {
    return null;
  }
}

export function compileRules(rules: readonly CategoryRule[]): CompiledRules {
  const compiled: CompiledRules = { exact: new Map(), contains: [], regex: [] };
  for (const rule of rules) {
    if (!rule.enabled) {
      continue;
    }
    if (rule.matchType === 'exact') {
      const key = normalizeDescription(rule.pattern);
      // The first of two equal exact patterns wins, as listed.
      if (!compiled.exact.has(key)) {
        compiled.exact.set(key, rule);
      }
    } else if (rule.matchType === 'contains') {
      compiled.contains.push({ pattern: normalizeDescription(rule.pattern), rule });
    } else {
      const pattern = buildRegex(rule.pattern);
      if (pattern) {
        compiled.regex.push({ pattern, rule });
      }
    }
  }
  // Stable sort: equal lengths keep the listed order.
  compiled.contains.sort((a, b) => b.pattern.length - a.pattern.length);
  return compiled;
}

/** The rule for a description: exact first, then the longest contains, then the first regex. */
export function matchRule(compiled: CompiledRules, description: string): CategoryRule | null {
  const text = normalizeDescription(description);
  return (
    compiled.exact.get(text) ??
    compiled.contains.find(({ pattern }) => pattern !== '' && text.includes(pattern))?.rule ??
    compiled.regex.find(({ pattern }) => pattern.test(text))?.rule ??
    null
  );
}

/** What a transaction offers for deriving its category. */
export interface ClassifiableTransaction {
  description: string;
  manual?: ManualCategory | null;
  ai?: { category: Category; subCategory?: string | null } | null;
}

/**
 * The shown category by precedence manual > rule > AI; null when none applies. `atIso`
 * is left out so results compare by content; the caller stamps it when writing.
 */
export function deriveClassification(
  tx: ClassifiableTransaction,
  compiled: CompiledRules,
  ruleSetVersion: number
): Omit<Classification, 'atIso'> | null {
  if (tx.manual) {
    return { category: tx.manual.category, subCategory: null, source: 'manual', ruleId: null, ruleSetVersion: null };
  }
  const rule = matchRule(compiled, tx.description);
  if (rule) {
    return { category: rule.category, subCategory: rule.subCategory, source: 'rule', ruleId: rule.id, ruleSetVersion };
  }
  if (tx.ai) {
    return { category: tx.ai.category, subCategory: tx.ai.subCategory ?? null, source: 'ai', ruleId: null, ruleSetVersion: null };
  }
  return null;
}

/** Whether a stored classification already says what a derived one says (time ignored). */
export function sameClassification(
  stored: Classification | null | undefined,
  derived: Omit<Classification, 'atIso'> | null
): boolean {
  if (!stored || !derived) {
    return !stored && !derived;
  }
  return (
    stored.category === derived.category &&
    stored.subCategory === derived.subCategory &&
    stored.source === derived.source &&
    stored.ruleId === derived.ruleId &&
    stored.ruleSetVersion === derived.ruleSetVersion
  );
}
