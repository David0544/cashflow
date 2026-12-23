import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import type { CategoriesDoc, Classification } from './api.js';
import {
  applyListEdit,
  listedSubCategory,
  parseEditCategories,
  planSubCategoryMove,
  resolveSubCategory,
  subCategoryUsage,
  withListedSubCategories,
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
    expect(() => parseEditCategories({ action: 'removeSubCategory', category: 'food', subCategory: 'x' })).toThrow(RequestError);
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

