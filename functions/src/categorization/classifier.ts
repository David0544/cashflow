// The boundary a future classifier package replaces (ADR-013): names in, answers out.
// The name map in front of it is the app's own cache and stays here.
import type { CategoryDef } from './api.js';
import type { NameAnswer } from './names.js';

/** One unknown name, with a transaction of it as a sample. */
export interface NameSample {
  /** The normalized name: the map key. */
  name: string;
  description: string;
  memo: string;
  signedAmount: number;
  currency: string;
}

export interface ClassifyResult {
  /** Answers by normalized name. */
  answers: Map<string, NameAnswer>;
  /** Names with no answer (failed or skipped); retried on the next run. */
  failed: string[];
  /** One message per failed call, for the run's record; empty when none failed. */
  errors: string[];
}

export interface NameClassifier {
  /** Shown to the admin and logged, e.g. the model name. */
  readonly model: string;
  /** Answers use the categories of `categories` and only their listed sub-categories. */
  classify(samples: readonly NameSample[], categories: readonly CategoryDef[]): Promise<ClassifyResult>;
}
