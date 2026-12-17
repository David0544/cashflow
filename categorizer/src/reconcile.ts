import type { Categorization, CategorizeBatchOutput } from './schemas.js';

// The schema guarantees each answer's shape, not that the model answered every
// input exactly once, so ids are checked here before anything is written.
export function reconcileCategorizations(
  inputIds: readonly string[],
  answers: readonly Categorization[]
): CategorizeBatchOutput {
  const expected = new Set(inputIds);
  const byId = new Map<string, Categorization>();
  const unexpected = new Set<string>();

  for (const answer of answers) {
    if (!expected.has(answer.id)) {
      unexpected.add(answer.id);
    } else if (!byId.has(answer.id)) {
      // On duplicates the first answer wins; a later one is not more trustworthy.
      byId.set(answer.id, answer);
    }
  }

  return {
    categorizations: inputIds.flatMap((id) => byId.get(id) ?? []),
    missingIds: inputIds.filter((id) => !byId.has(id)),
    unexpectedIds: [...unexpected]
  };
}
