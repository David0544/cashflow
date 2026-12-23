// The AI implementation of NameClassifier: batches of names through the Genkit flow,
// mapped back from short per-call ids. The flow is injected so tests need no model.
import * as logger from 'firebase-functions/logger';
import type { ClassifyResult, NameClassifier, NameSample } from '../classifier.js';
import type { NameAnswer } from '../names.js';
import { categorizeInBatches } from './batches.js';
import type { CategorizeNamesOutput, NameInput, NameOutput } from './schemas.js';

// 25 names per call keeps answers reliable; a few calls at once keeps a first run (hundreds
// of names) well inside the function timeout without hitting Vertex quotas.
const BATCH_SIZE = 25;
const CONCURRENCY = 4;
// A call that never answers fails its batch instead of holding the run until the function
// is killed (which saves nothing). The functions run for at most 540s (JOB_OPTIONS in
// handlers.ts): the last batch starts by 330s and ends by 420s, leaving time to read and write.
const BATCH_TIMEOUT_MS = 90_000;
const START_WITHIN_MS = 330_000;

export function answerFrom(output: NameOutput): NameAnswer {
  if (output.askEachTime || output.category === null) {
    return { askEachTime: true };
  }
  return { category: output.category, subCategory: output.subCategory?.trim() || null };
}

export function createAiClassifier(
  model: string,
  categorizeBatch: (input: { names: NameInput[] }, signal: AbortSignal) => Promise<CategorizeNamesOutput>
): NameClassifier {
  return {
    model,
    async classify(samples: readonly NameSample[]): Promise<ClassifyResult> {
      const inputs = samples.map(({ name: _name, ...sample }, index) => ({ id: String(index + 1), ...sample }));
      const outcome = await categorizeInBatches(inputs, (names, signal) => categorizeBatch({ names }, signal), {
        batchSize: BATCH_SIZE,
        concurrency: CONCURRENCY,
        timeoutMs: BATCH_TIMEOUT_MS,
        startWithinMs: START_WITHIN_MS,
        onBatch: (report) =>
          report.error ? logger.warn('Categorization batch failed', { model, ...report }) : logger.info('Categorization batch done', { model, ...report })
      });
      if (outcome.errors.length > 0) {
        logger.warn('Some categorization batches failed', { errors: outcome.errors });
      }
      const answers = new Map<string, NameAnswer>();
      for (const output of outcome.answers) {
        answers.set(samples[Number(output.id) - 1].name, answerFrom(output));
      }
      return { answers, failed: samples.filter(({ name }) => !answers.has(name)).map(({ name }) => name), errors: outcome.errors };
    }
  };
}
