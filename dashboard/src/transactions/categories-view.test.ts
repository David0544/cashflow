import { describe, expect, it } from 'vitest';
import type { CategoriesDoc } from '../../../functions/src/categorization/api.js';
import { categoryRows, describeEditCategories, subCategoriesOf, subCategoryLabel } from './categories-view.js';

const doc: CategoriesDoc = {
  categories: [
    { id: 'restaurants', label: 'Eating out', description: 'Cafes and more', subCategories: [{ id: 'Cafe', label: 'Coffee' }] },
    { id: 'groceries', label: 'Groceries', description: 'Food shopping', subCategories: [{ id: 'Bakery', label: 'Bakery' }] }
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
      ['Groceries', 0, 1]
    ]);
    expect(rows[0]!.subCategories).toEqual([{ id: 'Cafe', label: 'Coffee', listed: true, rules: 1, transactions: 2 }]);
    expect(rows[1]!.subCategories).toEqual([{ id: 'Bakery', label: 'Bakery', listed: true, rules: 0, transactions: 0 }]);
  });

  it('adds sub-categories the data uses but the list lacks, marked unlisted', () => {
    const rows = categoryRows(doc, { burger: { category: 'restaurants', subCategory: 'Fast food' } }, []);
    expect(rows[0]!.subCategories.map((sub) => [sub.label, sub.listed, sub.rules])).toEqual([
      ['Coffee', true, 0],
      ['Fast food', false, 1]
    ]);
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
});

