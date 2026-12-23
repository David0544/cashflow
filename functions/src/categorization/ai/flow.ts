import type { Genkit, ModelArgument } from 'genkit';
import { buildUserPrompt, SYSTEM_PROMPT } from './prompt.js';
import { reconcileAnswers } from './reconcile.js';
import { CategorizeNamesInputSchema, CategorizeNamesOutputSchema, ModelOutputSchema } from './schemas.js';

// The model is a parameter so tests can register a fake one with ai.defineModel.
export function defineCategorizeFlow(ai: Genkit, model: ModelArgument) {
  return ai.defineFlow(
    {
      name: 'categorizeNames',
      inputSchema: CategorizeNamesInputSchema,
      outputSchema: CategorizeNamesOutputSchema
    },
    async ({ names }, { abortSignal }) => {
      const response = await ai.generate({
        model,
        abortSignal,
        system: SYSTEM_PROMPT,
        prompt: buildUserPrompt(names),
        output: { schema: ModelOutputSchema }
      });
      if (!response.output) {
        throw new Error(`Model returned no structured output (finish reason: ${response.finishReason})`);
      }
      return reconcileAnswers(
        names.map((n) => n.id),
        response.output.answers
      );
    }
  );
}
