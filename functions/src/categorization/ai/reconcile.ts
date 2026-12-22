import type { CategorizeNamesOutput, NameOutput } from './schemas.js';

// The schema guarantees each answer's shape, not that the model answered every input
// exactly once, so ids are checked here before anything is saved.
export function reconcileAnswers(inputIds: readonly string[], answers: readonly NameOutput[]): CategorizeNamesOutput {
  const expected = new Set(inputIds);
  const byId = new Map<string, NameOutput>();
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
    answers: inputIds.flatMap((id) => byId.get(id) ?? []),
    missingIds: inputIds.filter((id) => !byId.has(id)),
    unexpectedIds: [...unexpected]
  };
}
