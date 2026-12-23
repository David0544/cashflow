import type { Genkit, ModelArgument } from 'genkit';
import { buildSystemPrompt, buildUserPrompt, DEFAULT_PROMPT_CATEGORIES } from './prompt.js';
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
    async ({ names, categories }, { abortSignal }) => {
      const response = await ai.generate({
        model,
        abortSignal,
        system: buildSystemPrompt(categories ?? DEFAULT_PROMPT_CATEGORIES),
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
