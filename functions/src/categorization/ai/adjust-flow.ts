import type { Genkit, ModelArgument } from 'genkit';
import { z } from 'genkit';
import { normalizeOperations } from '../adjust.js';
import type { ProposeRuleChangesRequest, RuleOperation } from '../api.js';
import { ADJUST_SYSTEM_PROMPT, buildAdjustPrompt } from './adjust-prompt.js';
import { AdjustModelOutputSchema } from './adjust-schemas.js';

// Validated by parseProposeRuleChanges before the flow runs; the Dev UI takes any JSON.
const AdjustInputSchema = z.object({ rules: z.array(z.any()), mismatches: z.array(z.any()), examples: z.array(z.any()) });
const AdjustOutputSchema = z.object({ operations: z.array(z.any()), dropped: z.number() });

/** The model proposes rule operations; the code keeps the valid ones. Model injected for tests. */
export function defineAdjustFlow(ai: Genkit, model: ModelArgument) {
  return ai.defineFlow({ name: 'adjustRules', inputSchema: AdjustInputSchema, outputSchema: AdjustOutputSchema }, async (input) => {
    const request = input as ProposeRuleChangesRequest;
    const response = await ai.generate({
      model,
      system: ADJUST_SYSTEM_PROMPT,
      prompt: buildAdjustPrompt(request),
      output: { schema: AdjustModelOutputSchema }
    });
    if (!response.output) {
      throw new Error(`Model returned no structured output (finish reason: ${response.finishReason})`);
    }
    return normalizeOperations(response.output.operations, request.rules) as { operations: RuleOperation[]; dropped: number };
  });
}
