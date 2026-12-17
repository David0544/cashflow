import { TRANSACTION_CATEGORIES } from '@finance-lab/shared';
import { z } from 'genkit';

// Only what the model needs: no account or card identifiers leave Firestore.
export const TransactionInputSchema = z.object({
  id: z.string(),
  date: z.string(),
  description: z.string(),
  memo: z.string(),
  signedAmount: z.number().describe('Negative = money out'),
  currency: z.string()
});
export type TransactionInput = z.infer<typeof TransactionInputSchema>;

export const CategorizationSchema = z.object({
  id: z.string().describe('The id of the input transaction, copied exactly'),
  category: z.enum(TRANSACTION_CATEGORIES),
  subCategory: z.string().describe('Short English label, e.g. "Supermarket", "Netflix", "Fuel"'),
  cadence: z.enum(['recurring', 'one_off', 'unknown']),
  confidence: z.number().min(0).max(1)
});
export type Categorization = z.infer<typeof CategorizationSchema>;

export const CategorizeBatchInputSchema = z.object({
  transactions: z.array(TransactionInputSchema).min(1)
});

// What the model must return; the flow then checks it against the input ids.
export const ModelOutputSchema = z.object({
  categorizations: z.array(CategorizationSchema)
});

export const CategorizeBatchOutputSchema = z.object({
  categorizations: z.array(CategorizationSchema),
  missingIds: z.array(z.string()).describe('Input ids the model returned no answer for'),
  unexpectedIds: z.array(z.string()).describe('Ids in the answer that were not in the input')
});
export type CategorizeBatchOutput = z.infer<typeof CategorizeBatchOutputSchema>;
