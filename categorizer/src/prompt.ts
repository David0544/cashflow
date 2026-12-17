import type { TransactionCategory } from '@finance-lab/shared';
import type { TransactionInput } from './schemas.js';

// Typed as a Record so adding a category without a description fails to compile.
const CATEGORY_GUIDE: Record<TransactionCategory, string> = {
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

export const SYSTEM_PROMPT = `You categorize Israeli credit card and bank transactions for a personal finance dashboard.
Descriptions are often in Hebrew, abbreviated or cut off, and may include a branch or city name.

Categories (use the id on the left exactly):
${Object.entries(CATEGORY_GUIDE)
  .map(([id, guide]) => `- ${id}: ${guide}`)
  .join('\n')}

Rules:
- Return exactly one categorization per input transaction, with its id copied exactly. Do not skip or invent ids.
- A refund (positive amount from a merchant) gets the same category as a purchase from that merchant.
- subCategory is a short English label for the kind of merchant or service, not the merchant's name unless it is a well-known service (e.g. "Netflix").
- cadence is "recurring" for subscriptions, utilities, insurance, rent and standing orders, "one_off" for regular purchases, "unknown" if you cannot tell.
- confidence is your probability (0 to 1) that the category is correct. Use a low value when you do not recognize the merchant, and use "other" only as a last resort.`;

export function buildUserPrompt(transactions: readonly TransactionInput[]): string {
  return `Categorize these transactions:\n${JSON.stringify(transactions, null, 2)}`;
}
