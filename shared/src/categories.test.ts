import { describe, expect, it } from 'vitest';
import { CATEGORIES } from '../../functions/src/categorization/api.js';
import { TRANSACTION_CATEGORIES } from './categories.js';

describe('category list', () => {
  it('matches the copy the functions keep (they cannot import this package)', () => {
    expect([...CATEGORIES]).toEqual([...TRANSACTION_CATEGORIES]);
  });
});
