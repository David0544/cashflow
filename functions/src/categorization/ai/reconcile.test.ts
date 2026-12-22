import { describe, expect, it } from 'vitest';
import { reconcileAnswers } from './reconcile.js';
import type { NameOutput } from './schemas.js';

const answer = (id: string, category: NameOutput['category'] = 'groceries'): NameOutput => ({ id, askEachTime: false, category, subCategory: 'Supermarket' });

describe('reconcileAnswers', () => {
  it('returns answers in input order when every id is answered once', () => {
    const result = reconcileAnswers(['a', 'b'], [answer('b'), answer('a')]);
    expect(result.answers.map((c) => c.id)).toEqual(['a', 'b']);
    expect(result.missingIds).toEqual([]);
    expect(result.unexpectedIds).toEqual([]);
  });

  it('reports ids the model skipped', () => {
    const result = reconcileAnswers(['a', 'b', 'c'], [answer('a')]);
    expect(result.answers.map((c) => c.id)).toEqual(['a']);
    expect(result.missingIds).toEqual(['b', 'c']);
  });

  it('drops and reports ids that were not in the input', () => {
    const result = reconcileAnswers(['a'], [answer('a'), answer('zzz'), answer('zzz')]);
    expect(result.answers.map((c) => c.id)).toEqual(['a']);
    expect(result.unexpectedIds).toEqual(['zzz']);
  });

  it('keeps the first answer when an id is answered twice', () => {
    const result = reconcileAnswers(['a'], [answer('a', 'health'), answer('a', 'other')]);
    expect(result.answers).toHaveLength(1);
    expect(result.answers[0].category).toBe('health');
  });
});
