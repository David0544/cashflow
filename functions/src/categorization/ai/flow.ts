import type { Genkit, ModelArgument } from 'genkit';
import { buildUserPrompt, SYSTEM_PROMPT } from './prompt.js';
import { reconcileCategorizations } from './reconcile.js';
import { CategorizeBatchInputSchema, CategorizeBatchOutputSchema, ModelOutputSchema } from './schemas.js';

// The model is a parameter so tests can register a fake one with ai.defineModel.
export function defineCategorizeFlow(ai: Genkit, model: ModelArgument) {
  return ai.defineFlow(
    {
      name: 'categorizeTransactions',
      inputSchema: CategorizeBatchInputSchema,
      outputSchema: CategorizeBatchOutputSchema
    },
    async ({ transactions }) => {
      const response = await ai.generate({
        model,
        system: SYSTEM_PROMPT,
        prompt: buildUserPrompt(transactions),
        output: { schema: ModelOutputSchema }
      });
      if (!response.output) {
        throw new Error(`Model returned no structured output (finish reason: ${response.finishReason})`);
      }
      return reconcileCategorizations(
        transactions.map((t) => t.id),
        response.output.categorizations
      );
    }
  );
}
