import { genkit, type GenerateRequest } from 'genkit';
import { describe, expect, it } from 'vitest';
import { defineCategorizeFlow } from './flow.js';
import type { TransactionInput } from './schemas.js';

const tx = (id: string, description: string): TransactionInput => ({
  id,
  date: '2026-12-01T00:00:00.000Z',
  description,
  memo: '',
  signedAmount: -50,
  currency: 'ILS'
});

// Runs the real flow and Genkit's output parsing, with a fake model in place of Gemini.
function setup(modelReply: unknown) {
  const ai = genkit({});
  const requests: GenerateRequest[] = [];
  const model = ai.defineModel({ name: 'fake-model' }, async (request) => {
    requests.push(request);
    return {
      message: { role: 'model', content: [{ text: JSON.stringify(modelReply) }] },
      finishReason: 'stop'
    };
  });
  return { flow: defineCategorizeFlow(ai, model), requests };
}

describe('categorizeTransactions flow', () => {
  it('sends the system prompt and transactions, and returns reconciled answers', async () => {
    const { flow, requests } = setup({
      categorizations: [
        { id: 'tx1', category: 'groceries', subCategory: 'Supermarket', cadence: 'one_off', confidence: 0.95 },
        { id: 'ghost', category: 'other', subCategory: 'Unknown', cadence: 'unknown', confidence: 0.1 }
      ]
    });

    const result = await flow({ transactions: [tx('tx1', 'שופרסל'), tx('tx2', 'פז')] });

    expect(result.categorizations).toEqual([
      { id: 'tx1', category: 'groceries', subCategory: 'Supermarket', cadence: 'one_off', confidence: 0.95 }
    ]);
    expect(result.missingIds).toEqual(['tx2']);
    expect(result.unexpectedIds).toEqual(['ghost']);

    const sentText = JSON.stringify(requests[0].messages);
    expect(sentText).toContain('You categorize Israeli');
    expect(sentText).toContain('tx2');
  });

  it('rejects a category outside the fixed list', async () => {
    const { flow } = setup({
      categorizations: [{ id: 'tx1', category: 'pets', subCategory: 'Vet', cadence: 'one_off', confidence: 0.9 }]
    });
    await expect(flow({ transactions: [tx('tx1', 'וטרינר')] })).rejects.toThrow();
  });
});
