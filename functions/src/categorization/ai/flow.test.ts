import { genkit, type GenerateRequest } from 'genkit';
import { describe, expect, it } from 'vitest';
import { defineCategorizeFlow } from './flow.js';
import type { NameInput } from './schemas.js';

const name = (id: string, description: string): NameInput => ({ id, description, memo: '', signedAmount: -50, currency: 'ILS' });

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

describe('categorizeNames flow', () => {
  it('sends the system prompt and names, and returns reconciled answers', async () => {
    const { flow, requests } = setup({
      answers: [
        { id: '1', askEachTime: false, category: 'groceries', subCategory: 'Supermarket' },
        { id: 'ghost', askEachTime: true, category: null, subCategory: null }
      ]
    });

    const result = await flow({ names: [name('1', 'שופרסל'), name('2', 'PAYPAL')] });

    expect(result.answers).toEqual([{ id: '1', askEachTime: false, category: 'groceries', subCategory: 'Supermarket' }]);
    expect(result.missingIds).toEqual(['2']);
    expect(result.unexpectedIds).toEqual(['ghost']);

    const sentText = JSON.stringify(requests[0].messages);
    expect(sentText).toContain('You categorize merchant names');
    expect(sentText).toContain('PAYPAL');
  });

  it('passes any category id through: the list is the admin\'s, answerFrom checks it (ADR-019)', async () => {
    const { flow } = setup({ answers: [{ id: '1', askEachTime: false, category: 'pets', subCategory: 'Vet' }] });
    await expect(flow({ names: [name('1', 'וטרינר')] })).resolves.toMatchObject({ answers: [{ category: 'pets' }] });
  });
});
