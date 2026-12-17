import type { TransactionAiClassification } from '@finance-lab/shared';
import { describe, expect, it } from 'vitest';
import { categorizeUncategorized, type CategorizeRunDeps } from './run.js';
import type { TransactionInput } from './schemas.js';

const txs: TransactionInput[] = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
  id,
  date: '2026-12-01T00:00:00.000Z',
  description: `merchant ${id}`,
  memo: '',
  signedAmount: -10,
  currency: 'ILS'
}));

function fakeDeps(overrides: Partial<CategorizeRunDeps> = {}) {
  const batches: string[][] = [];
  const saved: Map<string, TransactionAiClassification>[] = [];
  const logs: string[] = [];
  const deps: CategorizeRunDeps = {
    loadUncategorized: async () => txs,
    categorizeBatch: async (batch) => {
      batches.push(batch.map((t) => t.id));
      return {
        categorizations: batch.map((t) => ({ id: t.id, category: 'shopping', subCategory: 'Retail', cadence: 'one_off', confidence: 0.8 })),
        missingIds: [],
        unexpectedIds: []
      };
    },
    saveClassifications: async (byId) => {
      saved.push(byId);
    },
    model: 'test-model',
    now: () => new Date('2026-12-18T10:00:00.000Z'),
    log: (message) => logs.push(message),
    ...overrides
  };
  return { deps, batches, saved, logs };
}

describe('categorizeUncategorized', () => {
  it('sends batches of the given size and saves each with model and timestamp', async () => {
    const { deps, batches, saved } = fakeDeps();
    const summary = await categorizeUncategorized(deps, { batchSize: 2, dryRun: false });

    expect(batches).toEqual([['a', 'b'], ['c', 'd'], ['e']]);
    expect(saved).toHaveLength(3);
    expect(saved[0].get('a')).toEqual({
      category: 'shopping',
      subCategory: 'Retail',
      cadence: 'one_off',
      confidence: 0.8,
      model: 'test-model',
      classifiedAtIso: '2026-12-18T10:00:00.000Z'
    });
    expect(summary).toEqual({ found: 5, attempted: 5, saved: 5, missing: 0, failedBatches: 0 });
  });

  it('saves nothing on a dry run', async () => {
    const { deps, saved, logs } = fakeDeps();
    const summary = await categorizeUncategorized(deps, { batchSize: 10, dryRun: true });
    expect(saved).toEqual([]);
    expect(summary.saved).toBe(0);
    expect(logs.some((line) => line.includes('merchant a') && line.includes('shopping / Retail'))).toBe(true);
  });

  it('respects the limit', async () => {
    const { deps, batches } = fakeDeps();
    const summary = await categorizeUncategorized(deps, { batchSize: 10, limit: 2, dryRun: false });
    expect(batches).toEqual([['a', 'b']]);
    expect(summary).toMatchObject({ found: 5, attempted: 2, saved: 2 });
  });

  it('keeps going after a failed batch and counts it', async () => {
    let call = 0;
    const { deps, saved } = fakeDeps();
    const ok = deps.categorizeBatch;
    deps.categorizeBatch = async (batch) => {
      call += 1;
      if (call === 1) throw new Error('quota exceeded');
      return ok(batch);
    };
    const summary = await categorizeUncategorized(deps, { batchSize: 3, dryRun: false });
    expect(saved).toHaveLength(1);
    expect(summary).toMatchObject({ saved: 2, failedBatches: 1 });
  });

  it('counts transactions the model skipped', async () => {
    const { deps } = fakeDeps({
      categorizeBatch: async (batch) => ({
        categorizations: [{ id: batch[0].id, category: 'other', subCategory: 'Unknown', cadence: 'unknown', confidence: 0.2 }],
        missingIds: batch.slice(1).map((t) => t.id),
        unexpectedIds: []
      })
    });
    const summary = await categorizeUncategorized(deps, { batchSize: 5, dryRun: false });
    expect(summary).toMatchObject({ saved: 1, missing: 4 });
  });
});
