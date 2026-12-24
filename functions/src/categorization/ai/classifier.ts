// The AI implementation of NameClassifier: batches of names through the Genkit flow,
// mapped back from short per-call ids. The flow is injected so tests need no model.
import * as logger from 'firebase-functions/logger';
import type { ClassifyResult, NameClassifier, NameSample } from '../classifier.js';
import type { CategoryDef } from '../api.js';
import { aiCategories, resolveSubCategory } from '../categories.js';
import type { NameAnswer } from '../names.js';
import { categorizeInBatches } from './batches.js';
import type { PromptCategory } from './prompt.js';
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

/**
 * The answer to save. A sub-category the list lacks (the model invented one despite the
 * prompt) is dropped rather than saved, so the map only holds listed ones (ADR-016). A
 * category the list lacks gives no answer: the name counts as failed and is asked again
 * on the next run (ADR-019).
 */
export function answerFrom(output: NameOutput, categories: readonly CategoryDef[]): NameAnswer | undefined {
  if (output.askEachTime || output.category === null) {
    return { askEachTime: true };
  }
  if (!categories.some((category) => category.id === output.category)) {
    return undefined;
  }
  return { category: output.category, subCategory: resolveSubCategory(categories, output.category, output.subCategory) ?? null };
}

/** The list as the prompt shows it: sub-categories by label. */
export function promptCategories(categories: readonly CategoryDef[]): PromptCategory[] {
  return categories.map(({ id, description, subCategories }) => ({ id, description, subCategories: subCategories.map((sub) => sub.label) }));
}

export function createAiClassifier(
  model: string,
  categorizeBatch: (input: { names: NameInput[]; categories: PromptCategory[] }, signal: AbortSignal) => Promise<CategorizeNamesOutput>
): NameClassifier {
  return {
    model,
    async classify(samples: readonly NameSample[], categories: readonly CategoryDef[]): Promise<ClassifyResult> {
      const inputs = samples.map(({ name: _name, ...sample }, index) => ({ id: String(index + 1), ...sample }));
      // Categories left out of totals are the admin's call only (ADR-020): the AI neither
      // sees them nor may answer with one.
      const pickable = aiCategories(categories);
      const listed = promptCategories(pickable);
      const outcome = await categorizeInBatches(inputs, (names, signal) => categorizeBatch({ names, categories: listed }, signal), {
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
        const answer = answerFrom(output, pickable);
        if (answer) {
          answers.set(samples[Number(output.id) - 1].name, answer);
        } else {
          logger.warn('Categorization answer with an unlisted category', { model, category: output.category });
        }
      }
      return { answers, failed: samples.filter(({ name }) => !answers.has(name)).map(({ name }) => name), errors: outcome.errors };
    }
  };
}
