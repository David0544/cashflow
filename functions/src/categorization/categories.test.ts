import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES, type CategoriesDoc } from './api.js';
import { subCategoriesInUse, withSubCategories } from './categories.js';

describe('subCategoriesInUse', () => {
  it('collects the pairs of map entries and classifications, trimmed', () => {
    const uses = subCategoriesInUse(
      {
        shufersal: { category: 'groceries', subCategory: 'Supermarket' },
        paypal: { askEachTime: true },
        wolt: { category: 'restaurants', subCategory: null }
      },
      [{ category: 'transport', subCategory: ' Fuel ' }, undefined, { category: 'restaurants', subCategory: '' }]
    );
    expect(uses).toEqual([
      { category: 'groceries', subCategory: 'Supermarket' },
      { category: 'transport', subCategory: 'Fuel' }
    ]);
  });

  it('ignores categories from earlier designs', () => {
    expect(subCategoriesInUse({}, [{ category: 'food', subCategory: 'Pizza' }])).toEqual([]);
  });
});

describe('withSubCategories', () => {
  it('starts from the built-in categories when there is no list, and must be written', () => {
    const { doc, added, changed } = withSubCategories(undefined, [
      { category: 'groceries', subCategory: 'Supermarket' },
      { category: 'groceries', subCategory: 'Bakery' },
      { category: 'groceries', subCategory: 'Supermarket' }
    ]);
    expect(doc.categories.map((category) => category.id)).toEqual(DEFAULT_CATEGORIES.map((category) => category.id));
    expect(doc.categories[0]).toMatchObject({
      id: 'groceries',
      label: 'Groceries',
      subCategories: [
        { id: 'Bakery', label: 'Bakery' },
        { id: 'Supermarket', label: 'Supermarket' }
      ]
    });
    expect({ added, changed }).toEqual({ added: 2, changed: true });
    expect(withSubCategories(undefined, []).changed).toBe(true);
  });

  it('adds only what the list lacks, keeping its labels and order', () => {
    const current: CategoriesDoc = {
      categories: [
        { id: 'restaurants', label: 'Eating out', description: 'd', subCategories: [{ id: 'Cafe', label: 'Coffee' }] },
        { id: 'groceries', label: 'Groceries', description: 'd', subCategories: [] }
      ]
    };
    const { doc, added, changed } = withSubCategories(current, [
      { category: 'restaurants', subCategory: 'Cafe' },
      { category: 'restaurants', subCategory: 'Bar' },
      { category: 'travel', subCategory: 'Hotel' }
    ]);
    expect(doc.categories.map((category) => category.id)).toEqual(['restaurants', 'groceries']);
    expect(doc.categories[0]!.subCategories).toEqual([
      { id: 'Bar', label: 'Bar' },
      { id: 'Cafe', label: 'Coffee' }
    ]);
    expect({ added, changed }).toEqual({ added: 1, changed: true });
    expect(current.categories[0]!.subCategories).toHaveLength(1);
  });

  it('changes nothing when the list is complete', () => {
    const current = withSubCategories(undefined, [{ category: 'groceries', subCategory: 'Bakery' }]).doc;
    expect(withSubCategories(current, [{ category: 'groceries', subCategory: 'Bakery' }])).toMatchObject({ added: 0, changed: false });
  });
});
