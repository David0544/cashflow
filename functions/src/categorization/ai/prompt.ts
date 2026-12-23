import { CATEGORIES, CATEGORY_INFO, type Category } from '../api.js';
import type { NameInput } from './schemas.js';

// What each category covers, for the model.
export const CATEGORY_GUIDE: Record<Category, string> = Object.fromEntries(
  CATEGORIES.map((id) => [id, CATEGORY_INFO[id].description])
) as Record<Category, string>;

export const SYSTEM_PROMPT = `You categorize merchant names from Israeli credit card and bank transactions for a personal finance dashboard.
Your answer is saved for the name and reused for every future transaction with it, so answer for the name, not for one purchase.
Descriptions are often in Hebrew, abbreviated or cut off, and may include a branch or city name. Each comes with one sample transaction.

Categories (use the id on the left exactly):
${Object.entries(CATEGORY_GUIDE)
  .map(([id, guide]) => `- ${id}: ${guide}`)
  .join('\n')}

Rules:
- Return exactly one answer per input name, with its id copied exactly. Do not skip or invent ids.
- Set askEachTime to true, with category and subCategory null, when the name alone cannot tell the category: payment platforms (PayPal, Google Pay without a merchant), transfers to people (Bit, PayBox), ATM withdrawals with no context, and general stores selling very different things. A person will categorize each such transaction.
- Otherwise set askEachTime to false and give the category. A refund (positive amount from a merchant) gets the same category as a purchase from that merchant.
- subCategory is a short English label for the kind of merchant or service, not the merchant's name unless it is a well-known service (e.g. "Netflix").
- Use "other" only as a last resort, for a name you recognize that fits no category; for a name you do not recognize, give your best guess.`;

export function buildUserPrompt(names: readonly NameInput[]): string {
  return `Categorize these names:\n${JSON.stringify(names, null, 2)}`;
}
