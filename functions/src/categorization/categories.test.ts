import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import type { CategoriesDoc, Classification } from './api.js';
import {
  aiCategories,
  applyListEdit,
  categoryIdFor,
  categoryUsage,
  isCategoryId,
  listedSubCategory,
  parseEditCategories,
  planSubCategoryMove,
  resolveSubCategory,
  subCategoryUsage,
  withListedSubCategories,
  withoutCategory,
  withoutSubCategory
} from './categories.js';

const list: CategoriesDoc = {
  categories: [
    {
      id: 'restaurants',
      label: 'Restaurants',
      description: 'd',
      subCategories: [
        { id: 'Fast food', label: 'Fast food' },
        { id: 'Fast Food', label: 'Fast Food' },
        { id: 'cafe_1', label: 'Cafe' }
      ]
    },
    { id: 'groceries', label: 'Groceries', description: 'd', subCategories: [] }
  ]
};
const ai = (category: Classification['category'], subCategory: string | null): Classification => ({ category, subCategory, byUser: false });

describe('resolveSubCategory', () => {
  it('prefers an exact id, then matches id or label ignoring case and spacing', () => {
    expect(resolveSubCategory(list.categories, 'restaurants', 'Fast Food')).toBe('Fast Food');
    expect(resolveSubCategory(list.categories, 'restaurants', ' fast  FOOD ')).toBe('Fast food');
    expect(resolveSubCategory(list.categories, 'restaurants', 'cafe')).toBe('cafe_1');
  });

  it('keeps none as none, and gives undefined for one the category lacks', () => {
    expect(resolveSubCategory(list.categories, 'restaurants', null)).toBeNull();
    expect(resolveSubCategory(list.categories, 'restaurants', ' ')).toBeNull();
    expect(resolveSubCategory(list.categories, 'restaurants', 'Pizza')).toBeUndefined();
    expect(resolveSubCategory(list.categories, 'groceries', 'Cafe')).toBeUndefined();
  });
});

describe('moving and removing a sub-category', () => {
  const names = {
    burger: { category: 'restaurants' as const, subCategory: 'Fast Food', byUser: true as const },
    falafel: { category: 'restaurants' as const, subCategory: 'Fast food' },
    shop: { category: 'groceries' as const, subCategory: 'Fast Food' },
    paypal: { askEachTime: true as const }
  };
  const transactions = [
    { id: 't1', classification: { ...ai('restaurants', 'Fast Food'), byRule: true as const } },
    { id: 't2', classification: { ...ai('restaurants', 'Fast Food'), byUser: true } },
    { id: 't3', classification: ai('restaurants', 'Fast food') },
    { id: 't4', classification: undefined }
  ];

  it('counts what uses one, in its category only', () => {
    expect(subCategoryUsage(names, transactions, 'restaurants', 'Fast Food')).toEqual({ rules: 1, transactions: 2 });
    expect(subCategoryUsage(names, transactions, 'restaurants', 'cafe_1')).toEqual({ rules: 0, transactions: 0 });
  });

  it('moves its rules and transactions, keeping who set them', () => {
    const plan = planSubCategoryMove(names, transactions, { category: 'restaurants', from: 'Fast Food', to: 'Fast food' });
    expect(plan.rules).toBe(1);
    expect(plan.names.burger).toEqual({ category: 'restaurants', subCategory: 'Fast food', byUser: true });
    expect(plan.names.shop).toBe(names.shop);
    expect(plan.writes).toEqual([
      { id: 't1', classification: { category: 'restaurants', subCategory: 'Fast food', byUser: false, byRule: true } },
      { id: 't2', classification: { category: 'restaurants', subCategory: 'Fast food', byUser: true } }
    ]);
    expect(planSubCategoryMove(names, transactions, { category: 'restaurants', from: 'Fast food', to: null }).names.falafel).toEqual({
      category: 'restaurants',
      subCategory: null
    });
  });

  it('removes a listed one, and gives undefined for one not listed', () => {
    const next = withoutSubCategory(list, 'restaurants', 'Fast Food');
    expect(next?.categories[0]!.subCategories.map((sub) => sub.id)).toEqual(['Fast food', 'cafe_1']);
    expect(list.categories[0]!.subCategories).toHaveLength(3);
    expect(withoutSubCategory(list, 'groceries', 'Fast Food')).toBeUndefined();
  });
});

describe('parseEditCategories', () => {
  it('accepts a move, to a sub-category or to none, and a remove', () => {
    expect(parseEditCategories({ action: 'moveSubCategory', category: 'restaurants', from: 'Fast Food', to: 'Fast food' })).toEqual({
      action: 'moveSubCategory',
      category: 'restaurants',
      from: 'Fast Food',
      to: 'Fast food'
    });
    expect(parseEditCategories({ action: 'moveSubCategory', category: 'restaurants', from: 'Pizza', to: null })).toMatchObject({ to: null });
    expect(parseEditCategories({ action: 'removeSubCategory', category: 'restaurants', subCategory: 'Pizza' })).toEqual({
      action: 'removeSubCategory',
      category: 'restaurants',
      subCategory: 'Pizza'
    });
  });

  it('refuses unknown categories and actions, a missing sub-category, and a move to itself', () => {
    expect(() => parseEditCategories({ action: 'removeSubCategory', category: 'food & drink', subCategory: 'x' })).toThrow(RequestError);
    expect(() => parseEditCategories({ action: 'rename', category: 'restaurants' })).toThrow('Unknown action');
    expect(() => parseEditCategories({ action: 'removeSubCategory', category: 'restaurants', subCategory: ' ' })).toThrow('missing');
    expect(() => parseEditCategories({ action: 'moveSubCategory', category: 'restaurants', from: 'A', to: 'A' })).toThrow('different');
  });
});

describe('listedSubCategory', () => {
  it('gives the listed id or none, and refuses one the category lacks', () => {
    expect(listedSubCategory(list.categories, 'restaurants', 'CAFE')).toBe('cafe_1');
    expect(listedSubCategory(list.categories, 'restaurants', null)).toBeNull();
    expect(() => listedSubCategory(list.categories, 'groceries', 'Cafe')).toThrow('not a sub-category');
  });

  it('refuses a category the list does not hold (ADR-019)', () => {
    expect(() => listedSubCategory(list.categories, 'pets', null)).toThrow('not a category');
  });
});

describe('withListedSubCategories', () => {
  const edit = (subCategory: string | null) => ({
    name: 'burger',
    change: { category: 'restaurants' as const, subCategory },
    scope: 'future' as const,
    overrideManual: false
  });

  it('stores listed ids and leaves other edits alone', () => {
    const ask = { name: 'paypal', change: { askEachTime: true as const }, scope: 'future' as const, overrideManual: false };
    expect(withListedSubCategories(list.categories, [edit('cafe'), edit(null), ask])).toEqual([edit('cafe_1'), edit(null), ask]);
  });

  it('refuses a sub-category the category does not list', () => {
    expect(() => withListedSubCategories(list.categories, [edit('Pizza')])).toThrow('not a sub-category');
  });
});

describe('parseEditCategories for list edits', () => {
  it('trims and collapses names, and checks their length', () => {
    expect(parseEditCategories({ action: 'addSubCategory', category: 'restaurants', label: '  Fast   casual ' })).toEqual({
      action: 'addSubCategory',
      category: 'restaurants',
      label: 'Fast casual'
    });
    expect(() => parseEditCategories({ action: 'addSubCategory', category: 'restaurants', label: ' ' })).toThrow('1 to 60');
    expect(() => parseEditCategories({ action: 'updateCategory', category: 'restaurants', label: 'x'.repeat(41), description: 'd' })).toThrow('1 to 40');
    expect(() => parseEditCategories({ action: 'updateCategory', category: 'restaurants', label: 'Food', description: '' })).toThrow('description');
  });
});

describe('applyListEdit', () => {
  const subs = (doc: CategoriesDoc) => doc.categories[0]!.subCategories;

  it('adds a sub-category with its name as id, sorted, refusing a name taken', () => {
    const next = applyListEdit(list, { action: 'addSubCategory', category: 'restaurants', label: 'Bar' });
    expect(subs(next)[0]).toEqual({ id: 'Bar', label: 'Bar' });
    expect(subs(list)).toHaveLength(3);
    expect(() => applyListEdit(list, { action: 'addSubCategory', category: 'restaurants', label: 'cafe' })).toThrow('already has');
  });

  it("makes a new id unique when a renamed sub-category kept that text", () => {
    const diner = applyListEdit(list, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'Fast food', label: 'Diner' });
    const renamed = applyListEdit(diner, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'Fast Food', label: 'Burgers' });
    const added = applyListEdit(renamed, { action: 'addSubCategory', category: 'restaurants', label: 'Fast Food' });
    expect(subs(added).find((sub) => sub.label === 'Fast Food')).toEqual({ id: 'Fast Food (2)', label: 'Fast Food' });
  });

  it('renames a sub-category, keeping its id, refusing a name taken or one not listed', () => {
    const next = applyListEdit(list, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'cafe_1', label: 'Coffee' });
    expect(subs(next).find((sub) => sub.id === 'cafe_1')).toEqual({ id: 'cafe_1', label: 'Coffee' });
    expect(() => applyListEdit(list, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'cafe_1', label: 'fast food' })).toThrow('already has');
    expect(applyListEdit(list, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'cafe_1', label: 'CAFE' }).categories[0]!.subCategories.find((sub) => sub.id === 'cafe_1')?.label).toBe('CAFE');
    expect(() => applyListEdit(list, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'Pizza', label: 'Pie' })).toThrow('not in');
  });

  it("updates a category's name and description, refusing another category's name", () => {
    const next = applyListEdit(list, { action: 'updateCategory', category: 'groceries', label: 'Food shopping', description: 'Supermarkets' });
    expect(next.categories[1]).toMatchObject({ id: 'groceries', label: 'Food shopping', description: 'Supermarkets' });
    expect(() => applyListEdit(list, { action: 'updateCategory', category: 'groceries', label: 'restaurants', description: 'd' })).toThrow('already named');
    expect(applyListEdit(list, { action: 'updateCategory', category: 'groceries', label: 'Groceries', description: 'New' }).categories[1]!.description).toBe('New');
  });

  it('refuses a category the list lacks', () => {
    expect(() => applyListEdit(list, { action: 'addSubCategory', category: 'travel', label: 'Hotel' })).toThrow('not in the list');
  });
});

describe('Hebrew labels', () => {
  const subs = (doc: CategoriesDoc) => doc.categories[0]!.subCategories;

  it('parses an optional Hebrew name: absent keeps it, empty removes it', () => {
    expect(parseEditCategories({ action: 'updateCategory', category: 'groceries', label: 'Groceries', description: 'd' })).not.toHaveProperty('labelHe');
    expect(parseEditCategories({ action: 'updateCategory', category: 'groceries', label: 'Groceries', labelHe: '  מכולת   ושוק ', description: 'd' })).toMatchObject({ labelHe: 'מכולת ושוק' });
    expect(parseEditCategories({ action: 'renameSubCategory', category: 'restaurants', subCategory: 'cafe_1', label: 'Cafe', labelHe: ' ' })).toMatchObject({ labelHe: '' });
    expect(parseEditCategories({ action: 'addSubCategory', category: 'restaurants', label: 'Bar', labelHe: 'בר' })).toMatchObject({ labelHe: 'בר' });
    expect(() => parseEditCategories({ action: 'addCategory', label: 'Pets', labelHe: 'א'.repeat(41), description: 'd' })).toThrow('at most 40');
    expect(() => parseEditCategories({ action: 'addCategory', label: 'Pets', labelHe: 5, description: 'd' })).toThrow('text');
  });

  it('sets, keeps and removes a category\'s Hebrew name, unique among the categories', () => {
    const named = applyListEdit(list, { action: 'updateCategory', category: 'groceries', label: 'Groceries', labelHe: 'מכולת', description: 'd' });
    expect(named.categories[1]!.labelHe).toBe('מכולת');
    expect(applyListEdit(named, { action: 'updateCategory', category: 'groceries', label: 'Food', description: 'd' }).categories[1]!.labelHe).toBe('מכולת');
    expect(applyListEdit(named, { action: 'updateCategory', category: 'groceries', label: 'Food', labelHe: '', description: 'd' }).categories[1]).not.toHaveProperty('labelHe');
    expect(() => applyListEdit(named, { action: 'updateCategory', category: 'restaurants', label: 'Restaurants', labelHe: 'מכולת', description: 'd' })).toThrow('in Hebrew');
    expect(() => applyListEdit(named, { action: 'addCategory', label: 'Pets', labelHe: ' מכולת ', description: 'd' })).toThrow('in Hebrew');
    expect(applyListEdit(list, { action: 'addCategory', label: 'Pets', labelHe: '', description: 'd' }).categories.at(-1)).not.toHaveProperty('labelHe');
  });

  it('sets a sub-category\'s Hebrew name on add and rename, unique within its category', () => {
    const added = applyListEdit(list, { action: 'addSubCategory', category: 'restaurants', label: 'Bar', labelHe: 'בר' });
    expect(subs(added).find((sub) => sub.id === 'Bar')).toEqual({ id: 'Bar', label: 'Bar', labelHe: 'בר' });
    const renamed = applyListEdit(added, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'cafe_1', label: 'Cafe', labelHe: 'בית קפה' });
    expect(subs(renamed).find((sub) => sub.id === 'cafe_1')).toEqual({ id: 'cafe_1', label: 'Cafe', labelHe: 'בית קפה' });
    expect(() => applyListEdit(renamed, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'cafe_1', label: 'Cafe', labelHe: 'בר' })).toThrow('in Hebrew');
    expect(applyListEdit(renamed, { action: 'renameSubCategory', category: 'restaurants', subCategory: 'Bar', label: 'Bar', labelHe: 'בר' }).categories[0]!.subCategories).toHaveLength(4);
  });
});


describe('adding and removing a category (ADR-019)', () => {
  it('makes an id from the name: lowercase, any script, unique', () => {
    expect(categoryIdFor('Pets & Vet', [])).toBe('pets_vet');
    expect(categoryIdFor('  חיות מחמד ', [])).toBe('חיות_מחמד');
    expect(categoryIdFor('Pets', ['pets', 'pets_2'])).toBe('pets_3');
    expect(categoryIdFor('!!!', [])).toBe('category');
  });

  it('checks only an id\'s shape', () => {
    expect(isCategoryId('pets_vet')).toBe(true);
    expect(isCategoryId('חיות_מחמד')).toBe(true);
    expect(isCategoryId('a b')).toBe(false);
    expect(isCategoryId('')).toBe(false);
    expect(isCategoryId(5)).toBe(false);
  });

  it('parses add and remove, refusing to remove the fallback', () => {
    expect(parseEditCategories({ action: 'addCategory', label: ' Pets ', description: ' vets ' })).toEqual({ action: 'addCategory', label: 'Pets', description: 'vets' });
    expect(() => parseEditCategories({ action: 'addCategory', label: 'Pets', description: ' ' })).toThrow(RequestError);
    expect(parseEditCategories({ action: 'removeCategory', category: 'pets' })).toEqual({ action: 'removeCategory', category: 'pets' });
    expect(() => parseEditCategories({ action: 'removeCategory', category: 'other' })).toThrow('cannot be removed');
  });

  it('adds a category at the end with no sub-categories, refusing a name taken', () => {
    const next = applyListEdit(list, { action: 'addCategory', label: 'Pets', description: 'vets' });
    expect(next.categories.at(-1)).toEqual({ id: 'pets', label: 'Pets', description: 'vets', subCategories: [] });
    expect(list.categories).toHaveLength(2);
    expect(() => applyListEdit(list, { action: 'addCategory', label: ' groceries ', description: 'd' })).toThrow('already named');
  });

  it('adds a category left out of totals (ADR-020)', () => {
    expect(parseEditCategories({ action: 'addCategory', label: 'Own', description: 'd', excludeFromTotals: true })).toMatchObject({ excludeFromTotals: true });
    const next = applyListEdit(list, { action: 'addCategory', label: 'Own', description: 'd', excludeFromTotals: true });
    expect(next.categories.at(-1)).toEqual({ id: 'own', label: 'Own', description: 'd', subCategories: [], excludeFromTotals: true });
    expect(applyListEdit(list, { action: 'addCategory', label: 'Own', description: 'd', excludeFromTotals: false }).categories.at(-1)).not.toHaveProperty('excludeFromTotals');
  });

  it('refuses a category past the limit', () => {
    const full: CategoriesDoc = {
      categories: Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, label: `C${i}`, description: 'd', subCategories: [] }))
    };
    expect(() => applyListEdit(full, { action: 'addCategory', label: 'More', description: 'd' })).toThrow('at most 40');
  });

  it('counts the rules, memo conditions included, and the transactions that use a category', () => {
    const names = {
      vet: { category: 'pets', subCategory: null },
      shop: { category: 'shopping', subCategory: null, memoRules: [{ contains: 'dog', category: 'pets', subCategory: null }] },
      paypal: { askEachTime: true as const, memoRules: [{ contains: 'cat', category: 'pets', subCategory: null }] },
      wolt: { category: 'restaurants', subCategory: null }
    };
    const transactions = [
      { id: 't1', classification: ai('pets', null) },
      { id: 't2', classification: ai('shopping', null) },
      { id: 't3', classification: undefined }
    ];
    expect(categoryUsage(names, transactions, 'pets')).toEqual({ rules: 3, transactions: 1 });
    expect(categoryUsage(names, transactions, 'travel')).toEqual({ rules: 0, transactions: 0 });
  });

  it('removes a listed category, never the fallback', () => {
    expect(withoutCategory(list, 'groceries')?.categories.map((category) => category.id)).toEqual(['restaurants']);
    expect(withoutCategory(list, 'pets')).toBeUndefined();
    const withOther: CategoriesDoc = { categories: [...list.categories, { id: 'other', label: 'Other', description: 'd', subCategories: [] }] };
    expect(withoutCategory(withOther, 'other')).toBeUndefined();
  });
});

describe('categories left out of totals (ADR-020)', () => {
  const update = (excludeFromTotals?: boolean) =>
    ({ action: 'updateCategory', category: 'groceries', label: 'Groceries', description: 'd', ...(excludeFromTotals === undefined ? {} : { excludeFromTotals }) }) as const;

  it('parses the flag as optional, refusing a non-boolean and leaving out the fallback', () => {
    expect(parseEditCategories(update())).not.toHaveProperty('excludeFromTotals');
    expect(parseEditCategories(update(true))).toMatchObject({ excludeFromTotals: true });
    expect(() => parseEditCategories({ ...update(), excludeFromTotals: 'yes' })).toThrow('true or false');
    expect(() => parseEditCategories({ ...update(true), category: 'other' })).toThrow('Other cannot be left out');
    expect(parseEditCategories({ ...update(false), category: 'other' })).toMatchObject({ excludeFromTotals: false });
  });

  it('sets the flag, drops it when unset, and keeps it when the update leaves it out', () => {
    const on = applyListEdit(list, update(true));
    expect(on.categories[1]!.excludeFromTotals).toBe(true);
    expect(applyListEdit(on, update()).categories[1]!.excludeFromTotals).toBe(true);
    expect(applyListEdit(on, update(false)).categories[1]).not.toHaveProperty('excludeFromTotals');
  });

  it('leaves such categories out of what the AI may pick', () => {
    const on = applyListEdit(list, update(true));
    expect(aiCategories(on.categories).map((category) => category.id)).toEqual(['restaurants']);
  });
});
