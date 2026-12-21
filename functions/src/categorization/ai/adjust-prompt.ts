// The Adjust prompt (ADR-012): the model proposes rule changes that make the rules give
// the labels of the mismatched transactions, without breaking what they already get right.
import type { ProposeRuleChangesRequest } from '../api.js';
import { CATEGORY_GUIDE } from './prompt.js';

export const ADJUST_SYSTEM_PROMPT = `You maintain the rules that categorize Israeli credit card and bank transactions for a personal finance dashboard.
A rule matches a transaction's description after both are lowercased, trimmed and whitespace-collapsed:
- exact: the whole description equals the pattern
- contains: the description contains the pattern (when several match, the longest pattern wins)
- regex: a case-insensitive JavaScript regular expression
Exact rules are checked first, then contains, then regex.

Categories (use the id on the left exactly):
${Object.entries(CATEGORY_GUIDE)
  .map(([id, guide]) => `- ${id}: ${guide}`)
  .join('\n')}

You get the current rules, the mismatches (transactions the rules get wrong: no rule matches, or a rule matches with another category), and examples (other transactions each rule already gets right or wrong, with their correct category).

Propose the fewest operations that make the rules give each mismatch its label:
- Prefer "contains" with the merchant's distinctive name stem, so other branches match too (e.g. "שופרסל", not "שופרסל דיל כפר סבא"). Drop city and branch names.
- Use "exact" only when a shorter pattern would catch other merchants; use "regex" rarely.
- Change a rule's category only if its examples agree; otherwise add a more specific rule (longer contains wins) or leave the mismatch alone.
- Leave alone merchants whose transactions belong to different categories (transfers like Bit or PayBox, cash withdrawals, general stores with mixed purchases): the AI handles those case by case.
- Delete a rule only when it is wrong for most of its examples or duplicates another rule.
- Never touch rules unrelated to the mismatches. Copy rule ids exactly. Return an empty list if no rule change would help.`;

export function buildAdjustPrompt({ rules, mismatches, examples }: ProposeRuleChangesRequest): string {
  const compactRules = rules.map(({ id, pattern, matchType, category, enabled }) => ({ id, pattern, matchType, category, enabled }));
  return [
    `Current rules:\n${JSON.stringify(compactRules, null, 2)}`,
    `Mismatches (labelSource "manual" was checked by a person; "ai" may be wrong):\n${JSON.stringify(mismatches, null, 2)}`,
    `Examples per rule:\n${JSON.stringify(examples, null, 2)}`
  ].join('\n\n');
}
