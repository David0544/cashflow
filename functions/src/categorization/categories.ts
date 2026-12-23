// Pure rules for the categories list (ADR-016): matching a value to the list, and moving
// or removing a sub-category. No Firebase imports; tested in categories.test.ts.
import { RequestError } from '../admin-access.js';
import {
  CATEGORIES,
  DEFAULT_CATEGORIES,
  type CategoriesDoc,
  type Category,
  type CategoryDef,
  type Classification,
  type EditCategoriesRequest,
  type NameEntry,
  MAX_CATEGORY_DESCRIPTION,
  MAX_CATEGORY_LABEL,
  MAX_SUB_CATEGORY_LABEL
} from './api.js';
import type { NameMap } from './names.js';
import type { RuleEdit } from './rules.js';

const isCategory = (value: unknown): value is Category => CATEGORIES.includes(value as Category);

/** The list to work with: the stored one, or the built-in categories while there is none. */
export function categoriesOf(doc: CategoriesDoc | undefined): readonly CategoryDef[] {
  return doc?.categories ?? DEFAULT_CATEGORIES;
}

const loose = (text: string) => text.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * The listed sub-category a value stands for in a category: its id, matched exactly, else
 * by id or label ignoring case and spacing (the AI writes "Fast Food" for "Fast food").
 * Null stays null (none); undefined: not in the category's list.
 */
export function resolveSubCategory(categories: readonly CategoryDef[], category: Category, value: string | null): string | null | undefined {
  if (value === null || value.trim() === '') {
    return null;
  }
  const subs = categories.find((candidate) => candidate.id === category)?.subCategories ?? [];
  const exact = subs.find((sub) => sub.id === value);
  if (exact) {
    return exact.id;
  }
  const key = loose(value);
  return subs.find((sub) => loose(sub.id) === key || loose(sub.label) === key)?.id;
}

type Stored = { id: string; classification: Classification | undefined };

const holds = (category: Category, subCategory: string) => (value: { category: Category | null; subCategory: string | null } | undefined) =>
  value?.category === category && value.subCategory === subCategory;

/** True when the entry's own rule or one of its memo conditions (ADR-018) holds the value. */
const entryUses = (entry: NameEntry, used: ReturnType<typeof holds>): boolean =>
  ('category' in entry && used(entry)) || (entry.memoRules ?? []).some(used);

/** How many rules (map entries, counting their memo conditions) and transactions use a sub-category of a category. */
export function subCategoryUsage(names: NameMap, transactions: readonly Stored[], category: Category, subCategory: string): { rules: number; transactions: number } {
  const used = holds(category, subCategory);
  return {
    rules: Object.values(names).filter((entry) => entryUses(entry, used)).length,
    transactions: transactions.filter((tx) => used(tx.classification)).length
  };
}

/**
 * Moving a sub-category: the map with each entry of `from` (in the category) set to `to`,
 * its memo conditions too, and the transactions of `from` with their new classification.
 * Everything else on them (who set it, the Rule mark) stays.
 */
export function planSubCategoryMove(
  names: NameMap,
  transactions: readonly Stored[],
  move: { category: Category; from: string; to: string | null }
): { names: NameMap; rules: number; writes: { id: string; classification: Classification }[] } {
  const used = holds(move.category, move.from);
  const next: NameMap = {};
  let rules = 0;
  for (const [name, entry] of Object.entries(names)) {
    if (!entryUses(entry, used)) {
      next[name] = entry;
      continue;
    }
    const moved: NameEntry = 'category' in entry && used(entry) ? { ...entry, subCategory: move.to } : { ...entry };
    if (entry.memoRules) {
      moved.memoRules = entry.memoRules.map((rule) => (used(rule) ? { ...rule, subCategory: move.to } : rule));
    }
    next[name] = moved;
    rules += 1;
  }
  const writes = transactions.flatMap(({ id, classification }) =>
    classification && used(classification) ? [{ id, classification: { ...classification, subCategory: move.to } }] : []
  );
  return { names: next, rules, writes };
}

/** The list without a sub-category; undefined when the category does not list it. */
export function withoutSubCategory(doc: CategoriesDoc, category: Category, subCategory: string): CategoriesDoc | undefined {
  const target = doc.categories.find((candidate) => candidate.id === category);
  if (!target?.subCategories.some((sub) => sub.id === subCategory)) {
    return undefined;
  }
  return {
    categories: doc.categories.map((candidate) =>
      candidate === target ? { ...candidate, subCategories: candidate.subCategories.filter((sub) => sub.id !== subCategory) } : candidate
    )
  };
}

function invalid(message: string): never {
  throw new RequestError('invalid-argument', message);
}

const subCategoryText = (value: unknown, what: string): string => {
  if (typeof value !== 'string' || value.trim() === '' || value.length > 100) {
    invalid(`${what} is missing.`);
  }
  return value;
};

/** Trimmed text of 1 to `max` characters, spacing collapsed. */
const labelText = (value: unknown, what: string, max: number): string => {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (text === '' || text.length > max) {
    invalid(`${what} is 1 to ${max} characters.`);
  }
  return text;
};

/** Validates an editCategories request's shape; whether its sub-categories exist is checked against the list. */
export function parseEditCategories(data: unknown): EditCategoriesRequest {
  const { action, category, from, to, subCategory, label, description } = (data ?? {}) as Record<string, unknown>;
  if (!isCategory(category)) {
    invalid('Unknown category.');
  }
  if (action === 'moveSubCategory') {
    const source = subCategoryText(from, 'The sub-category to move');
    const target = to === null ? null : subCategoryText(to, 'The sub-category to move to');
    if (source === target) {
      invalid('Move to a different sub-category.');
    }
    return { action, category, from: source, to: target };
  }
  if (action === 'removeSubCategory') {
    return { action, category, subCategory: subCategoryText(subCategory, 'The sub-category to remove') };
  }
  if (action === 'addSubCategory') {
    return { action, category, label: labelText(label, 'A sub-category name', MAX_SUB_CATEGORY_LABEL) };
  }
  if (action === 'renameSubCategory') {
    return {
      action,
      category,
      subCategory: subCategoryText(subCategory, 'The sub-category to rename'),
      label: labelText(label, 'A sub-category name', MAX_SUB_CATEGORY_LABEL)
    };
  }
  if (action === 'updateCategory') {
    return {
      action,
      category,
      label: labelText(label, 'A category name', MAX_CATEGORY_LABEL),
      description: labelText(description, 'A description', MAX_CATEGORY_DESCRIPTION)
    };
  }
  invalid('Unknown action.');
}

/**
 * The edits with each sub-category as its listed id (Edit rules picks from the list, but
 * the list can change while the dialog is open). Refuses one the category does not list.
 */
export function withListedSubCategories(categories: readonly CategoryDef[], edits: readonly RuleEdit[]): RuleEdit[] {
  return edits.map((edit) => {
    const { change } = edit;
    if ('remove' in change) {
      return edit;
    }
    const memo = change.memoRules
      ? {
          memoRules: change.memoRules.map((rule) => ({
            ...rule,
            subCategory: listedSubCategory(categories, rule.category, rule.subCategory)
          }))
        }
      : {};
    return 'category' in change
      ? { ...edit, change: { ...change, subCategory: listedSubCategory(categories, change.category, change.subCategory), ...memo } }
      : { ...edit, change: { ...change, ...memo } };
  });
}

/** A value as the category's listed sub-category id (or none); refuses one the category does not list. */
export function listedSubCategory(categories: readonly CategoryDef[], category: Category, value: string | null): string | null {
  const subCategory = resolveSubCategory(categories, category, value);
  if (subCategory === undefined) {
    invalid(`"${value}" is not a sub-category of ${category}. Pick one from the list.`);
  }
  return subCategory;
}

type ListEdit = Extract<EditCategoriesRequest, { action: 'addSubCategory' | 'renameSubCategory' | 'updateCategory' }>;

/**
 * The list after adding a sub-category, renaming one, or updating a category's label and
 * description. Labels stay unique (ignoring case and spacing) among a category's
 * sub-categories and among the categories. A new sub-category's id is its label, made
 * unique against the ids in use (a renamed one keeps its old text as id).
 */
export function applyListEdit(doc: CategoriesDoc, request: ListEdit): CategoriesDoc {
  const target = doc.categories.find((candidate) => candidate.id === request.category);
  if (!target) {
    throw new RequestError('not-found', `${request.category} is not in the list.`);
  }
  const replace = (next: CategoryDef): CategoriesDoc => ({
    categories: doc.categories.map((candidate) => (candidate === target ? next : candidate))
  });
  const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);
  const subNamed = (label: string, except?: string) =>
    target.subCategories.some((sub) => sub.id !== except && loose(sub.label) === loose(label));

  if (request.action === 'updateCategory') {
    if (doc.categories.some((other) => other !== target && loose(other.label) === loose(request.label))) {
      throw new RequestError('already-exists', `A category is already named "${request.label}".`);
    }
    return replace({ ...target, label: request.label, description: request.description });
  }
  if (request.action === 'addSubCategory') {
    if (subNamed(request.label)) {
      throw new RequestError('already-exists', `${target.label} already has "${request.label}".`);
    }
    let id = request.label;
    for (let n = 2; target.subCategories.some((sub) => sub.id === id); n += 1) {
      id = `${request.label} (${n})`;
    }
    return replace({ ...target, subCategories: [...target.subCategories, { id, label: request.label }].sort(byLabel) });
  }
  if (!target.subCategories.some((sub) => sub.id === request.subCategory)) {
    throw new RequestError('not-found', `"${request.subCategory}" is not in ${target.label}.`);
  }
  if (subNamed(request.label, request.subCategory)) {
    throw new RequestError('already-exists', `${target.label} already has "${request.label}".`);
  }
  return replace({
    ...target,
    subCategories: target.subCategories.map((sub) => (sub.id === request.subCategory ? { ...sub, label: request.label } : sub)).sort(byLabel)
  });
}

