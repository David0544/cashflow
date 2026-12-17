// Categorizes every transaction in Firestore that has no `ai` field yet.
// Usage (repo root): npm run categorize -w categorizer -- [--dry-run] [--limit N] [--batch-size N]
// --dry-run prints the answers without writing them.
import { parseArgs } from 'node:util';
import { loadUncategorized, saveClassifications } from './firestore.js';
import { categorizeFlow, MODEL_NAME } from './genkit.js';
import { categorizeUncategorized } from './run.js';

const { values } = parseArgs({
  options: {
    'dry-run': { type: 'boolean', default: false },
    limit: { type: 'string' },
    'batch-size': { type: 'string', default: '25' }
  }
});

function positiveInt(name: string, raw: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`--${name} must be a positive integer, got "${raw}"`);
  }
  return value;
}

const summary = await categorizeUncategorized(
  {
    loadUncategorized,
    categorizeBatch: (transactions) => categorizeFlow({ transactions }),
    saveClassifications,
    model: MODEL_NAME,
    now: () => new Date(),
    log: (message) => console.log(message)
  },
  {
    batchSize: positiveInt('batch-size', values['batch-size']),
    limit: values.limit === undefined ? undefined : positiveInt('limit', values.limit),
    dryRun: values['dry-run']
  }
);

console.log(`\nModel ${MODEL_NAME}${values['dry-run'] ? ' (dry run, nothing saved)' : ''}`);
console.log(JSON.stringify(summary));
if (summary.failedBatches > 0) {
  process.exitCode = 1;
}
