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
  // A plain string: the list is the admin's (ADR-019); answerFrom drops an unlisted one.
  category: z.string().nullable().describe('One of the listed category ids, copied exactly; null when askEachTime'),
  subCategory: z.string().nullable().describe("One of the chosen category's sub-categories, copied exactly; null when none fits or askEachTime")
});
export type NameOutput = z.infer<typeof NameOutputSchema>;

// A category as the prompt lists it (ADR-016); absent in the input: the built-in ones.
export const PromptCategorySchema = z.object({
  id: z.string(),
  description: z.string(),
  subCategories: z.array(z.string()).describe("The sub-categories' labels")
});

export const CategorizeNamesInputSchema = z.object({
  names: z.array(NameInputSchema).min(1),
  categories: z.array(PromptCategorySchema).optional()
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
