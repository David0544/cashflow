// Pure rules for the Categorization tab's categories table (ADR-016). No Firebase or React
// imports; tested in Node.
import {
  DEFAULT_CATEGORIES,
  FALLBACK_CATEGORY,
  type CategoriesDoc,
  type CategoryDef,
  type Classification,
  type EditCategoriesRequest,
  type EditCategoriesResponse
} from '../../../functions/src/categorization/api.js';
import type { NameMap } from '../../../functions/src/categorization/names.js';
import { plural } from '../format.js';

/** How many rules (name map entries) and transactions use a category or sub-category. */
export interface Usage {
  rules: number;
  transactions: number;
}

export interface SubCategoryRow extends Usage {
  id: string;
  label: string;
  /** The Hebrew name (ADR-023); '' when none. */
  labelHe: string;
  /** False: used by the data but missing from the list (imported later, or not at all). */
  listed: boolean;
}

export interface CategoryRow extends Usage {
  id: string;
  label: string;
  /** The Hebrew name (ADR-023); '' when none. */
  labelHe: string;
  description: string;
  /** Home leaves it out of totals, and the AI never picks it (ADR-020). */
  excludeFromTotals: boolean;
  subCategories: SubCategoryRow[];
}

/**
 * One row per category of the list, in its order, with its sub-categories and what uses
 * them. Without a list (not imported yet) the built-in categories show. Sub-categories the
 * data uses but the list lacks come after the listed ones, marked unlisted.
 */
export function categoryRows(
  doc: CategoriesDoc | undefined,
  names: NameMap,
  classifications: readonly (Classification | null | undefined)[]
): CategoryRow[] {
  const rows: CategoryRow[] = (doc?.categories ?? DEFAULT_CATEGORIES).map((category) => ({
    id: category.id,
    label: category.label,
    labelHe: category.labelHe ?? '',
    description: category.description,
    excludeFromTotals: category.excludeFromTotals === true,
    rules: 0,
    transactions: 0,
    subCategories: category.subCategories.map((sub) => ({ ...sub, labelHe: sub.labelHe ?? '', listed: true, rules: 0, transactions: 0 }))
  }));
  const countCategory = (category: string, field: keyof Usage) => {
    const row = rows.find((candidate) => candidate.id === category);
    if (row) {
      row[field] += 1;
    }
  };
  const countSubCategory = (category: string, subCategory: string, field: keyof Usage) => {
    const row = rows.find((candidate) => candidate.id === category);
    if (!row) {
      return;
    }
    let sub = row.subCategories.find((candidate) => candidate.id === subCategory);
    if (!sub) {
      sub = { id: subCategory, label: subCategory, labelHe: '', listed: false, rules: 0, transactions: 0 };
      row.subCategories.push(sub);
    }
    sub[field] += 1;
  };
  // A rule counts once per category and once per sub-category it leads to, through its own
  // rule or a memo condition (ADR-018), as the functions count it before a move or removal.
  for (const entry of Object.values(names)) {
    const targets = [...('category' in entry ? [entry] : []), ...(entry.memoRules ?? [])];
    new Set(targets.map((target) => target.category)).forEach((category) => countCategory(category, 'rules'));
    new Set(targets.flatMap((target) => (target.subCategory ? [JSON.stringify([target.category, target.subCategory])] : []))).forEach((key) => {
      const [category, subCategory] = JSON.parse(key) as [string, string];
      countSubCategory(category, subCategory, 'rules');
    });
  }
  for (const classification of classifications) {
    if (classification?.category) {
      countCategory(classification.category, 'transactions');
      if (classification.subCategory) {
        countSubCategory(classification.category, classification.subCategory, 'transactions');
      }
    }
  }
  return rows;
}

/** A sub-category's label in its category; the id itself when the list lacks it. */
export function subCategoryLabel(categories: readonly CategoryDef[], category: string, subCategory: string): string {
  return categories.find((candidate) => candidate.id === category)?.subCategories.find((sub) => sub.id === subCategory)?.label ?? subCategory;
}

/** A category's listed sub-categories; none for an unknown category. */
export function subCategoriesOf(categories: readonly CategoryDef[], category: string): CategoryDef['subCategories'] {
  return categories.find((candidate) => candidate.id === category)?.subCategories ?? [];
}

/** The result line after a change to the categories list. */
export function describeEditCategories(request: EditCategoriesRequest, result: EditCategoriesResponse): string {
  switch (request.action) {
    case 'removeSubCategory':
      return `"${request.subCategory}" removed.`;
    case 'addSubCategory':
      return `"${request.label}" added.`;
    case 'renameSubCategory':
      // The id may be an earlier name, so only the new one shows.
      return `Renamed to "${request.label}".`;
    case 'updateCategory':
      return `${request.label} saved.`;
    case 'addCategory':
      return `${request.label} added.`;
    case 'removeCategory':
      return 'Category removed.';
    case 'moveSubCategory': {
      const to = request.to === null ? 'no sub-category' : `"${request.to}"`;
      return `${plural(result.rules, 'rule')} and ${plural(result.transactions, 'transaction')} moved from "${request.from}" to ${to}.`;
    }
  }
}

/**
 * Why a category cannot be removed (ADR-019), or undefined when it can: the AI's fallback
 * never, and any other only once no rule or transaction uses it. The server checks again.
 */
export function categoryRemovalBlocker(row: CategoryRow): string | undefined {
  if (row.id === FALLBACK_CATEGORY) {
    return 'The AI uses it when nothing else fits, so it stays.';
  }
  if (row.rules > 0 || row.transactions > 0) {
    return `Used by ${plural(row.rules, 'rule')} and ${plural(row.transactions, 'transaction')}: move them to another category first.`;
  }
  return undefined;
}

/** The description field's hint: the AI reads it, unless the category is left out of totals (ADR-020). */
export function descriptionHint(excludeFromTotals: boolean): string {
  return excludeFromTotals ? '(a note for you: the AI never picks this category)' : '(the AI reads it to decide what belongs here)';
}

/** The sub-category filters' "No sub-category"; no real sub-category is spelled like this. */
export const NO_SUB_CATEGORY = '(none)';
