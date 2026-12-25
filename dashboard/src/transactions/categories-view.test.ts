import { describe, expect, it } from 'vitest';
import type { CategoriesDoc } from '../../../functions/src/categorization/api.js';
import {
  categoryRemovalBlocker,
  categoryRows,
  describeEditCategories,
  descriptionHint,
  subCategoriesOf,
  subCategoryLabel,
  type CategoryRow
} from './categories-view.js';
import { he } from '../i18n/he.js';

const doc: CategoriesDoc = {
  categories: [
    { id: 'restaurants', label: 'Eating out', description: 'Cafes and more', subCategories: [{ id: 'Cafe', label: 'Coffee' }] },
    { id: 'groceries', label: 'Groceries', description: 'Food shopping', subCategories: [{ id: 'Bakery', label: 'Bakery' }] },
    { id: 'own_transfers', label: 'Own transfers', description: 'Between my accounts', subCategories: [], excludeFromTotals: true }
  ]
};

describe('categoryRows', () => {
  it('counts rules and transactions per category and sub-category, in the list order', () => {
    const rows = categoryRows(
      doc,
      {
        aroma: { category: 'restaurants', subCategory: 'Cafe' },
        wolt: { category: 'restaurants', subCategory: null },
        paypal: { askEachTime: true }
      },
      [
        { category: 'restaurants', subCategory: 'Cafe', byUser: false },
        { category: 'restaurants', subCategory: 'Cafe', byUser: false },
        { category: 'groceries', subCategory: null, byUser: true },
        { category: null, subCategory: null, byUser: false },
        undefined
      ]
    );
    expect(rows.map((row) => [row.label, row.rules, row.transactions])).toEqual([
      ['Eating out', 2, 2],
      ['Groceries', 0, 1],
      ['Own transfers', 0, 0]
    ]);
    expect(rows.map((row) => row.excludeFromTotals)).toEqual([false, false, true]);
    expect(rows[0]!.subCategories).toEqual([{ id: 'Cafe', label: 'Coffee', labelHe: '', listed: true, rules: 1, transactions: 2 }]);
    expect(rows[1]!.subCategories).toEqual([{ id: 'Bakery', label: 'Bakery', labelHe: '', listed: true, rules: 0, transactions: 0 }]);
  });

  it('adds sub-categories the data uses but the list lacks, marked unlisted', () => {
    const rows = categoryRows(doc, { burger: { category: 'restaurants', subCategory: 'Fast food' } }, []);
    expect(rows[0]!.subCategories.map((sub) => [sub.label, sub.listed, sub.rules])).toEqual([
      ['Coffee', true, 0],
      ['Fast food', false, 1]
    ]);
  });

  it('says the AI ignores the description of a category left out of totals (ADR-020)', () => {
    expect(descriptionHint(true)).toContain('never picks');
    expect(descriptionHint(false)).toContain('AI reads it');
  });

  it('shows the built-in categories while there is no list', () => {
    const rows = categoryRows(undefined, {}, []);
    expect(rows[0]).toMatchObject({ id: 'groceries', label: 'Groceries', subCategories: [] });
    expect(rows).toHaveLength(13);
  });
});

describe('subCategoryLabel and subCategoriesOf', () => {
  it("gives a sub-category's label, or its id when the list lacks it", () => {
    expect(subCategoryLabel(doc.categories, 'restaurants', 'Cafe')).toBe('Coffee');
    expect(subCategoryLabel(doc.categories, 'restaurants', 'Pizza')).toBe('Pizza');
  });

  it("lists a category's sub-categories, none for an unknown one", () => {
    expect(subCategoriesOf(doc.categories, 'groceries')).toEqual([{ id: 'Bakery', label: 'Bakery' }]);
    expect(subCategoriesOf(doc.categories, 'travel')).toEqual([]);
  });
});

describe('describeEditCategories', () => {
  it('describes a move, to a sub-category or to none, and a remove', () => {
    const counts = { rules: 1, transactions: 5 };
    expect(describeEditCategories({ action: 'moveSubCategory', category: 'restaurants', from: 'Fast Food', to: 'Fast food' }, counts)).toBe(
      '1 rule and 5 transactions moved from "Fast Food" to "Fast food".'
    );
    expect(describeEditCategories({ action: 'moveSubCategory', category: 'restaurants', from: 'Pizza', to: null }, counts)).toBe(
      '1 rule and 5 transactions moved from "Pizza" to no sub-category.'
    );
    const none = { rules: 0, transactions: 0 };
    expect(describeEditCategories({ action: 'removeSubCategory', category: 'restaurants', subCategory: 'Pizza' }, none)).toBe('"Pizza" removed.');
    expect(describeEditCategories({ action: 'addSubCategory', category: 'restaurants', label: 'Bar' }, none)).toBe('"Bar" added.');
    expect(describeEditCategories({ action: 'renameSubCategory', category: 'restaurants', subCategory: 'Cafe', label: 'Coffee' }, none)).toBe('Renamed to "Coffee".');
    expect(describeEditCategories({ action: 'updateCategory', category: 'restaurants', label: 'Eating out', description: 'd' }, none)).toBe('Eating out saved.');
  });

  it('names the category in Hebrew when the screen is in Hebrew and it has a Hebrew name', () => {
    const none = { rules: 0, transactions: 0 };
    const update = { action: 'updateCategory', category: 'restaurants', label: 'Eating out', labelHe: 'אוכל בחוץ', description: 'd' } as const;
    expect(describeEditCategories(update, none, he.categorization, 'he')).toBe('אוכל בחוץ נשמרה.');
    expect(describeEditCategories({ ...update, labelHe: '' }, none, he.categorization, 'he')).toBe('Eating out נשמרה.');
  });
});


describe('categoryRemovalBlocker (ADR-019)', () => {
  const row = (id: string, rules: number, transactions: number): CategoryRow => ({ id, label: id, labelHe: '', description: 'd', excludeFromTotals: false, subCategories: [], rules, transactions });

  it('allows removing an unused category', () => {
    expect(categoryRemovalBlocker(row('pets', 0, 0))).toBeUndefined();
  });

  it('refuses one in use, and the fallback', () => {
    expect(categoryRemovalBlocker(row('pets', 1, 3))).toBe('Used by 1 rule and 3 transactions: move them to another category first.');
    expect(categoryRemovalBlocker(row('other', 0, 0))).toContain('stays');
  });

  it('describes adding and removing', () => {
    const result = { rules: 0, transactions: 0 };
    expect(describeEditCategories({ action: 'addCategory', label: 'Pets', description: 'd' }, result)).toBe('Pets added.');
    expect(describeEditCategories({ action: 'removeCategory', category: 'pets' }, result)).toBe('Category removed.');
  });
});
