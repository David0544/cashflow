import { afterEach, describe, expect, it, vi } from 'vitest';
import { categorizeInBatches, type BatchReport } from './batches.js';
import type { CategorizeNamesOutput, NameInput } from './schemas.js';

const inputs: NameInput[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, description: `merchant ${id}`, memo: '', signedAmount: -10, currency: 'ILS' }));

const answerAll = async (batch: NameInput[]): Promise<CategorizeNamesOutput> => ({
  answers: batch.map((input) => ({ id: input.id, askEachTime: false, category: 'shopping', subCategory: 'Retail' })),
  missingIds: [],
  unexpectedIds: []
});

// Generous limits: the plain tests never reach them.
const limits = { timeoutMs: 60_000, startWithinMs: 60_000 };

describe('categorizeInBatches', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends batches of the given size and gathers every answer', async () => {
    const sent: string[][] = [];
    const outcome = await categorizeInBatches(
      inputs,
      async (batch) => {
        sent.push(batch.map((input) => input.id));
        return answerAll(batch);
      },
      { batchSize: 2, concurrency: 2, ...limits }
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
      { batchSize: 1, concurrency: 2, ...limits }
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
      { batchSize: 2, concurrency: 1, ...limits }
    );
    expect(outcome.failedIds).toEqual(['c', 'd']);
    expect(outcome.errors).toEqual(['quota exceeded']);
    expect(outcome.answers).toHaveLength(3);
  });

  it('passes on the ids the model skipped', async () => {
    const outcome = await categorizeInBatches(inputs, async (batch) => ({ answers: [], missingIds: batch.map((input) => input.id), unexpectedIds: [] }), {
      batchSize: 5,
      concurrency: 1,
      ...limits
    });
    expect(outcome.missingIds).toHaveLength(5);
  });

  it('fails a batch whose call never answers, aborts it, and goes on', async () => {
    vi.useFakeTimers();
    let aborted: unknown;
    const run = categorizeInBatches(
      inputs,
      (batch, signal) => {
        if (batch[0].id === 'a') {
          signal.addEventListener('abort', () => (aborted = signal.reason));
          return new Promise<never>(() => {});
        }
        return answerAll(batch);
      },
      { batchSize: 2, concurrency: 2, timeoutMs: 90_000, startWithinMs: 300_000 }
    );
    await vi.advanceTimersByTimeAsync(90_000);
    const outcome = await run;
    expect(outcome.failedIds).toEqual(['a', 'b']);
    expect(outcome.errors).toEqual(['Timed out after 90s']);
    expect(outcome.answers.map((answer) => answer.id)).toEqual(['c', 'd', 'e']);
    expect(aborted).toEqual(new Error('Timed out after 90s'));
  });

  it('starts no batch after the start window, so the run ends in time', async () => {
    vi.useFakeTimers();
    const sent: string[] = [];
    const run = categorizeInBatches(
      inputs,
      async (batch) => {
        sent.push(batch[0].id);
        await new Promise((resolve) => setTimeout(resolve, 40_000));
        return answerAll(batch);
      },
      { batchSize: 1, concurrency: 1, timeoutMs: 90_000, startWithinMs: 60_000 }
    );
    await vi.advanceTimersByTimeAsync(200_000);
    const outcome = await run;
    // a starts at 0s, b at 40s, c would start at 80s: past the window.
    expect(sent).toEqual(['a', 'b']);
    expect(outcome.failedIds).toEqual(['c', 'd', 'e']);
    expect(outcome.errors).toEqual(['3 of 5 batches not started: out of time']);
  });

  it('reports each batch it ran', async () => {
    const reports: BatchReport[] = [];
    await categorizeInBatches(
      inputs,
      async (batch) => {
        if (batch[0].id === 'e') {
          throw new Error('quota exceeded');
        }
        return answerAll(batch);
      },
      { batchSize: 2, concurrency: 1, ...limits, onBatch: (report) => reports.push(report) }
    );
    expect(reports.map(({ durationMs: _durationMs, ...rest }) => rest)).toEqual([
      { batch: 1, of: 3, size: 2, answered: 2 },
      { batch: 2, of: 3, size: 2, answered: 2 },
      { batch: 3, of: 3, size: 1, answered: 0, error: 'quota exceeded' }
    ]);
  });
});
