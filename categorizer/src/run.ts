import type { TransactionAiClassification } from '@finance-lab/shared';
import type { CategorizeBatchOutput, TransactionInput } from './schemas.js';

export interface CategorizeRunDeps {
  loadUncategorized: () => Promise<TransactionInput[]>;
  categorizeBatch: (transactions: TransactionInput[]) => Promise<CategorizeBatchOutput>;
  saveClassifications: (byId: Map<string, TransactionAiClassification>) => Promise<void>;
  model: string;
  now: () => Date;
  log: (message: string) => void;
}

export interface CategorizeRunOptions {
  batchSize: number;
  limit?: number;
  dryRun: boolean;
}

export interface CategorizeRunSummary {
  found: number;
  attempted: number;
  saved: number;
  missing: number;
  failedBatches: number;
}

// Each batch is saved before the next is sent, so a failure part-way keeps the
// earlier batches and a rerun only picks up what is still uncategorized.
export async function categorizeUncategorized(
  deps: CategorizeRunDeps,
  options: CategorizeRunOptions
): Promise<CategorizeRunSummary> {
  const found = await deps.loadUncategorized();
  const todo = options.limit === undefined ? found : found.slice(0, options.limit);
  const summary: CategorizeRunSummary = { found: found.length, attempted: todo.length, saved: 0, missing: 0, failedBatches: 0 };

  for (let start = 0; start < todo.length; start += options.batchSize) {
    const batch = todo.slice(start, start + options.batchSize);
    const label = `batch ${start / options.batchSize + 1} (${batch.length} transactions)`;
    let result: CategorizeBatchOutput;
    try {
      result = await deps.categorizeBatch(batch);
    } catch (error) {
      summary.failedBatches += 1;
      deps.log(`${label} failed: ${error instanceof Error ? error.message : String(error)}`);
      continue;
    }

    summary.missing += result.missingIds.length;
    if (result.missingIds.length > 0 || result.unexpectedIds.length > 0) {
      deps.log(`${label}: no answer for ${result.missingIds.length}, unexpected ids ${result.unexpectedIds.length}`);
    }

    const classifiedAtIso = deps.now().toISOString();
    const byId = new Map(
      result.categorizations.map(({ id, ...answer }) => [id, { ...answer, model: deps.model, classifiedAtIso }])
    );
    if (options.dryRun) {
      const inputs = new Map(batch.map((t) => [t.id, t]));
      for (const [id, c] of byId) {
        const t = inputs.get(id);
        deps.log(`${t?.date.slice(0, 10)}  ${t?.signedAmount}  ${t?.description}  ->  ${c.category} / ${c.subCategory} (${c.cadence}, ${c.confidence})`);
      }
    } else {
      await deps.saveClassifications(byId);
      summary.saved += byId.size;
    }
  }
  return summary;
}
