// Runs names through the model in batches, a few at a time, and gathers the answers.
// Pure apart from the injected model call; tested in batches.test.ts.
import type { CategorizeNamesOutput, NameInput, NameOutput } from './schemas.js';

export interface BatchRunOutcome {
  answers: NameOutput[];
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
  inputs: readonly NameInput[],
  categorizeBatch: (batch: NameInput[]) => Promise<CategorizeNamesOutput>,
  options: { batchSize: number; concurrency: number }
): Promise<BatchRunOutcome> {
  const batches: NameInput[][] = [];
  for (let start = 0; start < inputs.length; start += options.batchSize) {
    batches.push(inputs.slice(start, start + options.batchSize));
  }
  const outcome: BatchRunOutcome = { answers: [], missingIds: [], failedIds: [], errors: [] };
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const batch = batches[next++];
      try {
        const result = await categorizeBatch(batch);
        outcome.answers.push(...result.answers);
        outcome.missingIds.push(...result.missingIds);
      } catch (error) {
        outcome.failedIds.push(...batch.map((input) => input.id));
        outcome.errors.push(error instanceof Error ? error.message : String(error));
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.concurrency, batches.length) }, worker));
  return outcome;
}
