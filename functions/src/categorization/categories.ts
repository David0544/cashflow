// Pure rules for the categories list (ADR-016): which sub-categories the data uses, and
// the list with them added. No Firebase imports; tested in categories.test.ts.
import { CATEGORIES, DEFAULT_CATEGORIES, type CategoriesDoc, type Category, type CategoryDef } from './api.js';
import type { NameMap } from './names.js';

/** A sub-category the data uses, under its category. */
export interface SubCategoryUse {
  category: Category;
  subCategory: string;
}

const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category);

/**
 * Every category / sub-category pair in the name map's entries and the given
 * classifications (transactions'). Entries without a sub-category, ask-each-time names and
 * categories from earlier designs give none.
 */
export function subCategoriesInUse(
  names: NameMap,
  classifications: Iterable<{ category: unknown; subCategory: unknown } | null | undefined> = []
): SubCategoryUse[] {
  const uses: SubCategoryUse[] = [];
  const add = (category: unknown, subCategory: unknown) => {
    const text = typeof subCategory === 'string' ? subCategory.trim() : '';
    if (isCategory(category) && text) {
      uses.push({ category, subCategory: text });
    }
  };
  for (const entry of Object.values(names)) {
    if ('category' in entry) {
      add(entry.category, entry.subCategory);
    }
  }
  for (const classification of classifications) {
    add(classification?.category, classification?.subCategory);
  }
  return uses;
}

/**
 * The list with every used sub-category it lacks added under its category, with its text
 * as both id and label (so stored data needs no rewrite), sorted by label. Starts from the
 * built-in categories when there is no list yet. `added` counts the new sub-categories;
 * `changed` is false when the stored list is already complete, so nothing needs writing.
 */
export function withSubCategories(
  current: CategoriesDoc | undefined,
  uses: readonly SubCategoryUse[]
): { doc: CategoriesDoc; added: number; changed: boolean } {
  const categories: CategoryDef[] = (current?.categories ?? DEFAULT_CATEGORIES).map((category) => ({
    ...category,
    subCategories: [...category.subCategories]
  }));
  let added = 0;
  for (const { category, subCategory } of uses) {
    const target = categories.find((candidate) => candidate.id === category);
    if (target && !target.subCategories.some((sub) => sub.id === subCategory)) {
      target.subCategories.push({ id: subCategory, label: subCategory });
      added += 1;
    }
  }
  for (const category of categories) {
    category.subCategories.sort((a, b) => a.label.localeCompare(b.label));
  }
  return { doc: { categories }, added, changed: !current || added > 0 };
}
