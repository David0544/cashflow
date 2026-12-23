// Runs names through the model in batches, a few at a time, and gathers the answers.
// Pure apart from the injected model call; tested in batches.test.ts.
import type { CategorizeNamesOutput, NameInput, NameOutput } from './schemas.js';

export interface BatchRunOutcome {
  answers: NameOutput[];
  /** Inputs the model returned no answer for, in batches that succeeded. */
  missingIds: string[];
  /** Inputs of batches whose call failed, timed out or never started. */
  failedIds: string[];
  /** One message per failed batch (one for all batches not started), for the log. */
  errors: string[];
}

/** What one batch did, for the log. */
export interface BatchReport {
  /** 1-based position among `of` batches. */
  batch: number;
  of: number;
  size: number;
  durationMs: number;
  /** Answers the model gave; 0 when the call failed. */
  answered: number;
  error?: string;
}

export interface BatchRunOptions {
  batchSize: number;
  concurrency: number;
  /** A call still running after this fails its batch, and its signal aborts the request. */
  timeoutMs: number;
  /** Batches not started this long after the run began fail without a call, so the run ends in time. */
  startWithinMs: number;
  onBatch?: (report: BatchReport) => void;
}

/**
 * Splits `inputs` into batches of `batchSize` and runs up to `concurrency` at once. A
 * failed or timed-out batch is recorded and the rest go on, so one bad call loses only
 * its batch.
 */
export async function categorizeInBatches(
  inputs: readonly NameInput[],
  categorizeBatch: (batch: NameInput[], signal: AbortSignal) => Promise<CategorizeNamesOutput>,
  options: BatchRunOptions
): Promise<BatchRunOutcome> {
  const batches: NameInput[][] = [];
  for (let start = 0; start < inputs.length; start += options.batchSize) {
    batches.push(inputs.slice(start, start + options.batchSize));
  }
  const outcome: BatchRunOutcome = { answers: [], missingIds: [], failedIds: [], errors: [] };
  const startBy = Date.now() + options.startWithinMs;
  let notStarted = 0;
  let next = 0;
  const worker = async () => {
    while (next < batches.length) {
      const index = next++;
      const batch = batches[index];
      if (Date.now() > startBy) {
        outcome.failedIds.push(...batch.map((input) => input.id));
        notStarted += 1;
        continue;
      }
      const started = Date.now();
      const report = { batch: index + 1, of: batches.length, size: batch.length };
      try {
        const result = await withTimeout((signal) => categorizeBatch(batch, signal), options.timeoutMs);
        outcome.answers.push(...result.answers);
        outcome.missingIds.push(...result.missingIds);
        options.onBatch?.({ ...report, durationMs: Date.now() - started, answered: result.answers.length });
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        outcome.failedIds.push(...batch.map((input) => input.id));
        outcome.errors.push(message);
        options.onBatch?.({ ...report, durationMs: Date.now() - started, answered: 0, error: message });
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(options.concurrency, batches.length) }, worker));
  if (notStarted > 0) {
    outcome.errors.push(`${notStarted} of ${batches.length} batches not started: out of time`);
  }
  return outcome;
}

/**
 * Runs `call`, failing after `timeoutMs`. The signal aborts the request too, but the
 * race does not rely on it: a call that ignores its signal still cannot hold the run.
 */
async function withTimeout<T>(call: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`Timed out after ${Math.round(timeoutMs / 1000)}s`);
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  try {
    return await Promise.race([call(controller.signal), timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
