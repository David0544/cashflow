// What Adjust rules sends the model (ADR-012): the checked transactions the rules get
// wrong, grouped by description, and for each rule involved a few other labeled
// transactions it matches, so a proposed change can be weighed against them. Pure.
import {
  MAX_ADJUST_EXAMPLES,
  MAX_ADJUST_MISMATCHES,
  type CategoryRule,
  type ProposeRuleChangesRequest,
  type RuleExample,
  type RuleMismatch
} from '../../../functions/src/categorization/api.js';
import { compileRules, matchRule, normalizeDescription } from '../../../functions/src/categorization/rules.js';
import type { HomeTransaction } from '../home/home-view.js';
import { labelOf } from './evaluation.js';

/** Examples per rule: enough to show what a rule catches, small enough for the prompt. */
export const EXAMPLES_PER_RULE = 5;

export interface AdjustRequest {
  request: ProposeRuleChangesRequest;
  /** Checked transactions with a label that the rules get wrong. */
  mismatched: number;
  /** Groups left out over MAX_ADJUST_MISMATCHES (the smallest ones). */
  leftOut: number;
}

/** Null when no checked transaction has a label the rules get wrong: nothing to adjust. */
export function buildAdjustRequest(
  transactions: readonly HomeTransaction[],
  rules: readonly CategoryRule[],
  selectedIds: ReadonlySet<string>
): AdjustRequest | null {
  const compiled = compileRules(rules);
  const groups = new Map<string, RuleMismatch>();
  let mismatched = 0;
  for (const tx of transactions) {
    const label = labelOf(tx);
    if (!selectedIds.has(tx.id) || label === undefined) {
      continue;
    }
    const rule = matchRule(compiled, tx.description);
    if (rule?.category === label) {
      continue;
    }
    mismatched += 1;
    const key = `${normalizeDescription(tx.description)}\u0000${label}`;
    const group = groups.get(key);
    if (group) {
      group.count += 1;
      if (tx.manual) group.labelSource = 'manual';
    } else {
      groups.set(key, { description: tx.description, label, labelSource: tx.manual ? 'manual' : 'ai', count: 1, ruleId: rule?.id ?? null });
    }
  }
  if (groups.size === 0) {
    return null;
  }
  const mismatches = [...groups.values()].sort((a, b) => b.count - a.count).slice(0, MAX_ADJUST_MISMATCHES);
  return {
    request: { rules: [...rules], mismatches, examples: examplesFor(transactions, compiled, mismatches) },
    mismatched,
    leftOut: groups.size - mismatches.length
  };
}

/** Distinct labeled descriptions each involved rule matches, other than the mismatches themselves. */
function examplesFor(
  transactions: readonly HomeTransaction[],
  compiled: ReturnType<typeof compileRules>,
  mismatches: readonly RuleMismatch[]
): RuleExample[] {
  const ruleIds = new Set(mismatches.flatMap((m) => (m.ruleId ? [m.ruleId] : [])));
  const seen = new Set(mismatches.map((m) => normalizeDescription(m.description)));
  const perRule = new Map<string, number>();
  const examples: RuleExample[] = [];
  for (const tx of transactions) {
    const label = labelOf(tx);
    const rule = label === undefined ? null : matchRule(compiled, tx.description);
    const key = normalizeDescription(tx.description);
    if (!rule || !ruleIds.has(rule.id) || seen.has(key) || (perRule.get(rule.id) ?? 0) >= EXAMPLES_PER_RULE) {
      continue;
    }
    seen.add(key);
    perRule.set(rule.id, (perRule.get(rule.id) ?? 0) + 1);
    examples.push({ ruleId: rule.id, description: tx.description, label: label! });
    if (examples.length >= MAX_ADJUST_EXAMPLES) {
      break;
    }
  }
  return examples;
}

/** The result line after Adjust: counts, what was dropped, and the next step. */
export function describeProposal(counts: { added: number; changed: number; deleted: number }, dropped: number, model: string): string {
  const total = counts.added + counts.changed + counts.deleted;
  if (total === 0) {
    return `${model} proposed no rule changes${dropped ? ` (${dropped} invalid dropped)` : ''}. Try editing the rules by hand or fixing labels.`;
  }
  return (
    `${model} proposed ${counts.added} added, ${counts.changed} changed, ${counts.deleted} deleted` +
    `${dropped ? ` (${dropped} invalid dropped)` : ''}. Highlighted below; review, edit, then Evaluate.`
  );
}
