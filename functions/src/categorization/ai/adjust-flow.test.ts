import { genkit, type GenerateRequest } from 'genkit';
import { describe, expect, it } from 'vitest';
import type { ProposeRuleChangesRequest } from '../api.js';
import { defineAdjustFlow } from './adjust-flow.js';
import { ADJUST_SYSTEM_PROMPT, buildAdjustPrompt } from './adjust-prompt.js';

const request: ProposeRuleChangesRequest = {
  rules: [{ id: 'pharm', pattern: 'סופר פארם', matchType: 'contains', category: 'shopping', subCategory: null, enabled: true }],
  mismatches: [
    { description: 'סופר פארם רמת גן', label: 'health', labelSource: 'manual', count: 3, ruleId: 'pharm' },
    { description: 'וולט תל אביב', label: 'restaurants', labelSource: 'ai', count: 2, ruleId: null }
  ],
  examples: [{ ruleId: 'pharm', description: 'סופר פארם', label: 'health' }]
};

const op = (fields: Record<string, unknown>) => ({ ruleId: null, pattern: null, matchType: null, category: null, subCategory: null, reason: 'r', ...fields });

// Runs the real flow and Genkit's output parsing, with a fake model in place of Gemini.
function setup(modelReply: unknown) {
  const ai = genkit({});
  const requests: GenerateRequest[] = [];
  const model = ai.defineModel({ name: 'fake-model' }, async (req) => {
    requests.push(req);
    return { message: { role: 'model', content: [{ text: JSON.stringify(modelReply) }] }, finishReason: 'stop' };
  });
  return { flow: defineAdjustFlow(ai, model), requests };
}

describe('adjustRules flow', () => {
  it('sends rules, mismatches and examples, and keeps only valid operations', async () => {
    const { flow, requests } = setup({
      operations: [
        op({ action: 'change', ruleId: 'pharm', category: 'health', reason: 'Pharmacy' }),
        op({ action: 'add', pattern: 'וולט', matchType: 'contains', category: 'restaurants', reason: 'Delivery' }),
        op({ action: 'delete', ruleId: 'ghost' })
      ]
    });

    const result = await flow(request);

    expect(result).toEqual({
      operations: [
        { action: 'change', ruleId: 'pharm', category: 'health', reason: 'Pharmacy' },
        { action: 'add', pattern: 'וולט', matchType: 'contains', category: 'restaurants', subCategory: null, reason: 'Delivery' }
      ],
      dropped: 1
    });
    const sent = JSON.stringify(requests[0].messages);
    expect(sent).toContain('You maintain the rules');
    expect(sent).toContain('וולט תל אביב');
  });
});

describe('adjust prompt', () => {
  it('lists the categories and sends descriptions unescaped', () => {
    expect(ADJUST_SYSTEM_PROMPT).toContain('- groceries: ');
    expect(ADJUST_SYSTEM_PROMPT).not.toContain('\\n');
    const prompt = buildAdjustPrompt(request);
    expect(prompt).toContain('"id": "pharm"');
    expect(prompt).toContain('סופר פארם רמת גן');
    expect(prompt).toContain('"labelSource": "manual"');
  });
});
