import { CATEGORIES } from '../api.js';
import { z } from 'genkit';

// One name with a sample transaction. Only what the model needs: no account or card
// identifiers leave Firestore. `id` is a short per-call id, easier to copy than Hebrew.
export const NameInputSchema = z.object({
  id: z.string(),
  description: z.string(),
  memo: z.string(),
  signedAmount: z.number().describe('Negative = money out'),
  currency: z.string()
});
export type NameInput = z.infer<typeof NameInputSchema>;

export const NameOutputSchema = z.object({
  id: z.string().describe('The id of the input name, copied exactly'),
  askEachTime: z.boolean().describe('True when the name alone cannot tell the category (payment platforms, transfers, general stores)'),
  category: z.enum(CATEGORIES).nullable().describe('Null when askEachTime'),
  subCategory: z.string().nullable().describe('Short English label, e.g. "Supermarket", "Netflix", "Fuel"; null when askEachTime')
});
export type NameOutput = z.infer<typeof NameOutputSchema>;

export const CategorizeNamesInputSchema = z.object({
  names: z.array(NameInputSchema).min(1)
});

// What the model must return; the flow then checks it against the input ids.
export const ModelOutputSchema = z.object({
  answers: z.array(NameOutputSchema)
});

export const CategorizeNamesOutputSchema = z.object({
  answers: z.array(NameOutputSchema),
  missingIds: z.array(z.string()).describe('Input ids the model returned no answer for'),
  unexpectedIds: z.array(z.string()).describe('Ids in the answer that were not in the input')
});
export type CategorizeNamesOutput = z.infer<typeof CategorizeNamesOutputSchema>;
