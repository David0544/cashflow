import { describe, expect, it } from 'vitest';
import { reconcileCategorizations } from './reconcile.js';
import type { Categorization } from './schemas.js';

const answer = (id: string, category: Categorization['category'] = 'groceries'): Categorization => ({
  id,
  category,
  subCategory: 'Supermarket',
  cadence: 'one_off',
  confidence: 0.9
});

describe('reconcileCategorizations', () => {
  it('returns answers in input order when every id is answered once', () => {
    const result = reconcileCategorizations(['a', 'b'], [answer('b'), answer('a')]);
    expect(result.categorizations.map((c) => c.id)).toEqual(['a', 'b']);
    expect(result.missingIds).toEqual([]);
    expect(result.unexpectedIds).toEqual([]);
  });

  it('reports ids the model skipped', () => {
    const result = reconcileCategorizations(['a', 'b', 'c'], [answer('a')]);
    expect(result.categorizations.map((c) => c.id)).toEqual(['a']);
    expect(result.missingIds).toEqual(['b', 'c']);
  });

  it('drops and reports ids that were not in the input', () => {
    const result = reconcileCategorizations(['a'], [answer('a'), answer('zzz'), answer('zzz')]);
    expect(result.categorizations.map((c) => c.id)).toEqual(['a']);
    expect(result.unexpectedIds).toEqual(['zzz']);
  });

  it('keeps the first answer when an id is answered twice', () => {
    const result = reconcileCategorizations(['a'], [answer('a', 'health'), answer('a', 'other')]);
    expect(result.categorizations).toHaveLength(1);
    expect(result.categorizations[0].category).toBe('health');
  });
});
