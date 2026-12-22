import { describe, expect, it } from 'vitest';
import { categorizeInBatches } from './batches.js';
import type { CategorizeNamesOutput, NameInput } from './schemas.js';

const inputs: NameInput[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, description: `merchant ${id}`, memo: '', signedAmount: -10, currency: 'ILS' }));

const answerAll = async (batch: NameInput[]): Promise<CategorizeNamesOutput> => ({
  answers: batch.map((input) => ({ id: input.id, askEachTime: false, category: 'shopping', subCategory: 'Retail' })),
  missingIds: [],
  unexpectedIds: []
});

describe('categorizeInBatches', () => {
  it('sends batches of the given size and gathers every answer', async () => {
    const sent: string[][] = [];
    const outcome = await categorizeInBatches(
      inputs,
      async (batch) => {
        sent.push(batch.map((input) => input.id));
        return answerAll(batch);
      },
      { batchSize: 2, concurrency: 2 }
    );
    expect(sent.flat().sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(sent.every((batch) => batch.length <= 2)).toBe(true);
    expect(outcome.answers.map((answer) => answer.id).sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(outcome).toMatchObject({ missingIds: [], failedIds: [], errors: [] });
  });

  it('runs no more than `concurrency` calls at once', async () => {
    let running = 0;
    let peak = 0;
    await categorizeInBatches(
      inputs,
      async (batch) => {
        running += 1;
        peak = Math.max(peak, running);
        await new Promise((resolve) => setTimeout(resolve, 5));
        running -= 1;
        return answerAll(batch);
      },
      { batchSize: 1, concurrency: 2 }
    );
    expect(peak).toBe(2);
  });

  it('keeps going after a failed batch and reports its ids', async () => {
    const outcome = await categorizeInBatches(
      inputs,
      async (batch) => {
        if (batch[0].id === 'c') {
          throw new Error('quota exceeded');
        }
        return answerAll(batch);
      },
      { batchSize: 2, concurrency: 1 }
    );
    expect(outcome.failedIds).toEqual(['c', 'd']);
    expect(outcome.errors).toEqual(['quota exceeded']);
    expect(outcome.answers).toHaveLength(3);
  });

  it('passes on the ids the model skipped', async () => {
    const outcome = await categorizeInBatches(inputs, async (batch) => ({ answers: [], missingIds: batch.map((input) => input.id), unexpectedIds: [] }), {
      batchSize: 5,
      concurrency: 1
    });
    expect(outcome.missingIds).toHaveLength(5);
  });
});
