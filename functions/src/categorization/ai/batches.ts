// Runs a selection through the model in batches, a few at a time, and gathers the
// answers. Pure apart from the injected model call; tested in batches.test.ts.
import type { Categorization, CategorizeBatchOutput, TransactionInput } from './schemas.js';

export interface BatchRunOutcome {
  categorizations: Categorization[];
  /** Inputs the model returned no answer for, in batches that succeeded. */
  missingIds: string[];
  /** Inputs of batches whose call failed. */
  failedIds: string[];
  /** One message per failed batch, for the log. */
  errors: string[];
}

/**
 * Splits `inputs` into batches of `batchSize` and runs up to `concurrency` at once. A
 * failed batch is recorded and the rest go on, so one bad call loses only its batch.
 */
export async function categorizeInBatches(
  inputs: readonly TransactionInput[],
  categorizeBatch: (batch: TransactionInput[]) => Promise<CategorizeBatchOutput>,
  options: { batchSize: number; concurrency: number }
): Promise<BatchRunOutcome> {
  const batches: TransactionInput[][] = [];
  for (let start = 0; start < inputs.length; start += options.batchSize) {
    batches.push(inputs.slice(start, start + options.batchSize));
  }
  const outcome: BatchRunOutcome = { categorizations: [], missingIds: [], failedIds: [], errors: [] };
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const batch = batches[next++];
      try {
        const result = await categorizeBatch(batch);
        outcome.categorizations.push(...result.categorizations);
        outcome.missingIds.push(...result.missingIds);
      } catch (error) {
        outcome.failedIds.push(...batch.map((tx) => tx.id));
        outcome.errors.push(error instanceof Error ? error.message : String(error));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.concurrency, batches.length) }, worker));
  return outcome;
}

/** The `ai` field stored on a transaction for one answer. */
export function aiFieldFor(answer: Categorization, model: string, now: Date) {
  const { id: _id, ...fields } = answer;
  return { ...fields, model, classifiedAtIso: now.toISOString() };
}
