import type { Category } from '../api.js';
import type { NameInput } from './schemas.js';

// Typed as a Record so adding a category without a description fails to compile.
export const CATEGORY_GUIDE: Record<Category, string> = {
  groceries: 'supermarkets, grocery and convenience stores, markets (e.g. Shufersal, Rami Levy, Victory, AM:PM)',
  restaurants: 'restaurants, cafes, bars, fast food, food delivery (e.g. Wolt, 10bis, Cibus)',
  transport: 'fuel, parking, tolls, public transport, taxis, car maintenance (e.g. Paz, Delek, Pango, Rav-Kav, Gett, Kvish 6)',
  housing: 'rent, mortgage, arnona, electricity, water, gas, home maintenance and furnishing',
  health: 'pharmacies, doctors, dentists, health funds, medical tests (e.g. Super-Pharm, Maccabi, Clalit)',
  shopping: 'clothing, electronics, general retail, online stores (e.g. AliExpress, Amazon, KSP, Zara)',
  subscriptions: 'recurring digital services, streaming, phone and internet, gyms (e.g. Netflix, Spotify, Partner, Bezeq)',
  travel: 'flights, hotels, travel agencies, purchases abroad while travelling',
  kids_education: 'schools, kindergartens, courses, tuition, books, kids activities',
  insurance_fees: 'insurance premiums, bank and card fees, interest, government fees',
  transfers_cash: 'bank transfers, Bit or PayBox payments to people, ATM cash withdrawals',
  income: 'salary, refunds of non-purchase origin, benefits, interest or dividends received',
  other: 'anything that clearly fits none of the above'
};

export const SYSTEM_PROMPT = `You categorize merchant names from Israeli credit card and bank transactions for a personal finance dashboard.
Your answer is saved for the name and reused for every future transaction with it, so answer for the name, not for one purchase.
Descriptions are often in Hebrew, abbreviated or cut off, and may include a branch or city name. Each comes with one sample transaction.

Categories (use the id on the left exactly):
${Object.entries(CATEGORY_GUIDE)
  .map(([id, guide]) => `- ${id}: ${guide}`)
  .join('\n')}

Rules:
- Return exactly one answer per input name, with its id copied exactly. Do not skip or invent ids.
- Set manualOnly to true, with category and subCategory null, when the name alone cannot tell the category: payment platforms (PayPal, Google Pay without a merchant), transfers to people (Bit, PayBox), ATM withdrawals with no context, and general stores selling very different things. A person will categorize each such transaction.
- Otherwise set manualOnly to false and give the category. A refund (positive amount from a merchant) gets the same category as a purchase from that merchant.
- subCategory is a short English label for the kind of merchant or service, not the merchant's name unless it is a well-known service (e.g. "Netflix").
- Use "other" only as a last resort, for a name you recognize that fits no category; for a name you do not recognize, give your best guess.`;

export function buildUserPrompt(names: readonly NameInput[]): string {
  return `Categorize these names:\n${JSON.stringify(names, null, 2)}`;
}
