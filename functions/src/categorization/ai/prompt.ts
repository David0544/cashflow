import { CATEGORIES, CATEGORY_INFO } from '../api.js';
import type { NameInput } from './schemas.js';

/** A category as the model sees it: id, what it covers, and its sub-categories' labels. */
export interface PromptCategory {
  id: string;
  description: string;
  subCategories: string[];
}

/** The built-in categories without sub-categories, for a run before the list exists. */
export const DEFAULT_PROMPT_CATEGORIES: PromptCategory[] = CATEGORIES.map((id) => ({ id, description: CATEGORY_INFO[id].description, subCategories: [] }));

function categoryLine({ id, description, subCategories }: PromptCategory): string {
  const subs = subCategories.length > 0 ? `\n  Sub-categories: ${subCategories.map((label) => JSON.stringify(label)).join(', ')}` : '\n  Sub-categories: none (use null)';
  return `- ${id}: ${description}${subs}`;
}

/** The system prompt for the given list (ADR-016): the categories and their sub-categories. */
export function buildSystemPrompt(categories: readonly PromptCategory[]): string {
  return `You categorize merchant names from Israeli credit card and bank transactions for a personal finance dashboard.
Your answer is saved for the name and reused for every future transaction with it, so answer for the name, not for one purchase.
Descriptions are often in Hebrew, abbreviated or cut off, and may include a branch or city name. Each comes with one sample transaction.

Categories (use the id on the left exactly):
${categories.map(categoryLine).join('\n')}

Rules:
- Return exactly one answer per input name, with its id copied exactly. Do not skip or invent ids.
- Set askEachTime to true, with category and subCategory null, when the name alone cannot tell the category: payment platforms (PayPal, Google Pay without a merchant), transfers to people (Bit, PayBox), ATM withdrawals with no context, and general stores selling very different things. A person will categorize each such transaction.
- Otherwise set askEachTime to false and give the category. A refund (positive amount from a merchant) gets the same category as a purchase from that merchant.
- subCategory is one of the sub-categories listed under the chosen category, copied exactly, or null when none fits. Never invent one.
- Use "other" only as a last resort, for a name you recognize that fits no category; for a name you do not recognize, give your best guess.`;
}

export function buildUserPrompt(names: readonly NameInput[]): string {
  return `Categorize these names:\n${JSON.stringify(names, null, 2)}`;
}
