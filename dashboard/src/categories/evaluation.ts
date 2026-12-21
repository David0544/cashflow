// Scoring a rule set against every transaction's label (ADR-012). A label is what a
// person or the model said: the manual category if set, else the AI's. Pure; tested in
// Node. Uses the functions' rule engine, so the score describes what Apply would do.
import type { Category, CategoryRule } from '../../../functions/src/categorization/api.js';
import { compileRules, matchRule, type CompiledRules } from '../../../functions/src/categorization/rules.js';
import type { HomeTransaction } from '../home/home-view.js';

export interface Score {
  transactions: number;
  /** Transactions some rule matches. */
  covered: number;
  /** Manual labels, and those a rule contradicts. Any contradiction is a rule to fix. */
  manual: { total: number; broken: number };
  /** AI-only labels a rule matches, and how many of those the rule agrees with. */
  ai: { matched: number; agree: number };
  /** Rows checked at evaluation time that have a label, and how many the rules now get right. */
  selected: { total: number; fixed: number };
  /** Enabled rules, and those that match no transaction at all. */
  rules: number;
  unusedRules: number;
}

/** What a person or the model said this transaction is; undefined when neither has. */
export function labelOf(tx: HomeTransaction): Category | undefined {
  return tx.manual?.category ?? tx.ai?.category;
}

/** A rule matches and says something other than the label. */
export function isDisagreement(tx: HomeTransaction, compiled: CompiledRules): boolean {
  const label = labelOf(tx);
  const rule = matchRule(compiled, tx.description);
  return label !== undefined && rule !== null && rule.category !== label;
}

export function evaluate(
  transactions: readonly HomeTransaction[],
  rules: readonly CategoryRule[],
  selectedIds: ReadonlySet<string>
): Score {
  const compiled = compileRules(rules);
  const used = new Set<string>();
  const score: Score = {
    transactions: transactions.length,
    covered: 0,
    manual: { total: 0, broken: 0 },
    ai: { matched: 0, agree: 0 },
    selected: { total: 0, fixed: 0 },
    rules: rules.filter((rule) => rule.enabled).length,
    unusedRules: 0
  };
  for (const tx of transactions) {
    const rule = matchRule(compiled, tx.description);
    const label = labelOf(tx);
    if (rule) {
      score.covered += 1;
      used.add(rule.id);
    }
    if (tx.manual) {
      score.manual.total += 1;
      if (rule && rule.category !== tx.manual.category) {
        score.manual.broken += 1;
      }
    } else if (tx.ai && rule) {
      score.ai.matched += 1;
      if (rule.category === tx.ai.category) {
        score.ai.agree += 1;
      }
    }
    if (selectedIds.has(tx.id) && label !== undefined) {
      score.selected.total += 1;
      if (rule?.category === label) {
        score.selected.fixed += 1;
      }
    }
  }
  score.unusedRules = rules.filter((rule) => rule.enabled && !used.has(rule.id)).length;
  return score;
}

function percent(part: number, whole: number): string {
  return whole === 0 ? '—' : `${Math.round((part / whole) * 100)}%`;
}

/** The score as short labeled parts, for one line under the Rules table. */
export function describeScore(score: Score): string[] {
  return [
    `Manual: ${score.manual.broken} broken of ${score.manual.total}`,
    `AI agreement ${percent(score.ai.agree, score.ai.matched)} (${score.ai.agree}/${score.ai.matched})`,
    `Coverage ${percent(score.covered, score.transactions)} (${score.covered}/${score.transactions})`,
    `${score.rules} rules${score.unusedRules > 0 ? `, ${score.unusedRules} unused` : ''}`,
    ...(score.selected.total > 0 ? [`Selected: ${score.selected.fixed} of ${score.selected.total} right`] : [])
  ];
}
