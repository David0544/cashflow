// Pure rules for the categories list (ADR-016, ADR-019): matching a value to the list,
// moving or removing a sub-category, and adding or removing a category. No Firebase
// imports; tested in categories.test.ts.
import { RequestError } from '../admin-access.js';
import {
  DEFAULT_CATEGORIES,
  FALLBACK_CATEGORY,
  type CategoriesDoc,
  type Category,
  type CategoryDef,
  type Classification,
  type EditCategoriesRequest,
  type SubCategoryDef,
  type NameEntry,
  MAX_CATEGORIES,
  MAX_CATEGORY_DESCRIPTION,
  MAX_CATEGORY_LABEL,
  MAX_SUB_CATEGORY_LABEL
} from './api.js';
import type { NameMap } from './names.js';
import type { RuleEdit } from './rules.js';

/**
 * A category id's shape: letters (any script), digits and underscores. Whether the list
 * holds it is checked against the list (ADR-019), not here.
 */
export const isCategoryId = (value: unknown): value is Category => typeof value === 'string' && /^[\p{L}\p{N}_]{1,60}$/u.test(value);

/**
 * The id for a new category: its label lowercased, with runs of anything but letters and
 * digits as one underscore ("Pets & vet" → "pets_vet"), made unique against `taken`.
 */
export function categoryIdFor(label: string, taken: readonly string[]): Category {
  const base = label.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_+|_+$/g, '').slice(0, 50) || 'category';
  let id = base;
  for (let n = 2; taken.includes(id); n += 1) {
    id = `${base}_${n}`;
  }
  return id;
}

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

/** How many rules (map entries, counting their memo conditions) and transactions use a category (ADR-019). */
export function categoryUsage(names: NameMap, transactions: readonly Stored[], category: Category): { rules: number; transactions: number } {
  const used = (value: { category: Category | null } | undefined) => value?.category === category;
  return {
    rules: Object.values(names).filter((entry) => ('category' in entry && used(entry)) || (entry.memoRules ?? []).some(used)).length,
    transactions: transactions.filter((tx) => used(tx.classification)).length
  };
}

/** The list without a category; undefined when it does not hold it. Never FALLBACK_CATEGORY. */
export function withoutCategory(doc: CategoriesDoc, category: Category): CategoriesDoc | undefined {
  if (category === FALLBACK_CATEGORY || !doc.categories.some((candidate) => candidate.id === category)) {
    return undefined;
  }
  return { categories: doc.categories.filter((candidate) => candidate.id !== category) };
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

/**
 * The optional Hebrew label of an add or update, as a spread: absent stays absent (keep
 * it), and empty text stays empty (remove it).
 */
const hebrewLabel = (value: unknown, max: number): { labelHe?: string } => {
  if (value === undefined) {
    return {};
  }
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : invalid('A Hebrew name is text.');
  if (text.length > max) {
    invalid(`A Hebrew name is at most ${max} characters.`);
  }
  return { labelHe: text };
};

/** The optional excludeFromTotals of an add or update (ADR-020), as a spread: absent stays absent. */
const excludeFlag = (value: unknown): { excludeFromTotals?: boolean } => {
  if (value === undefined) {
    return {};
  }
  if (typeof value !== 'boolean') {
    invalid('Left out of totals is true or false.');
  }
  return { excludeFromTotals: value };
};

/** The categories the AI may answer with: every listed one but those left out of totals (ADR-020), which only an admin sets. */
export const aiCategories = (categories: readonly CategoryDef[]): CategoryDef[] => categories.filter((category) => !category.excludeFromTotals);

/** Validates an editCategories request's shape; whether its categories and sub-categories exist is checked against the list. */
export function parseEditCategories(data: unknown): EditCategoriesRequest {
  const { action, category, from, to, subCategory, label, labelHe, description, excludeFromTotals } = (data ?? {}) as Record<string, unknown>;
  if (action === 'addCategory') {
    return {
      action,
      label: labelText(label, 'A category name', MAX_CATEGORY_LABEL),
      ...hebrewLabel(labelHe, MAX_CATEGORY_LABEL),
      description: labelText(description, 'A description', MAX_CATEGORY_DESCRIPTION),
      ...excludeFlag(excludeFromTotals)
    };
  }
  if (!isCategoryId(category)) {
    invalid('Unknown category.');
  }
  if (action === 'removeCategory') {
    if (category === FALLBACK_CATEGORY) {
      invalid('Other cannot be removed: the AI uses it when nothing else fits.');
    }
    return { action, category };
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
    return {
      action,
      category,
      label: labelText(label, 'A sub-category name', MAX_SUB_CATEGORY_LABEL),
      ...hebrewLabel(labelHe, MAX_SUB_CATEGORY_LABEL)
    };
  }
  if (action === 'renameSubCategory') {
    return {
      action,
      category,
      subCategory: subCategoryText(subCategory, 'The sub-category to rename'),
      label: labelText(label, 'A sub-category name', MAX_SUB_CATEGORY_LABEL),
      ...hebrewLabel(labelHe, MAX_SUB_CATEGORY_LABEL)
    };
  }
  if (action === 'updateCategory') {
    const flag = excludeFlag(excludeFromTotals);
    if (category === FALLBACK_CATEGORY && flag.excludeFromTotals) {
      invalid('Other cannot be left out of totals: the AI uses it when nothing else fits.');
    }
    return {
      action,
      category,
      label: labelText(label, 'A category name', MAX_CATEGORY_LABEL),
      ...hebrewLabel(labelHe, MAX_CATEGORY_LABEL),
      description: labelText(description, 'A description', MAX_CATEGORY_DESCRIPTION),
      ...flag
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

/**
 * A value as the category's listed sub-category id (or none); refuses a category the list
 * does not hold (ADR-019) and a sub-category the category does not list.
 */
export function listedSubCategory(categories: readonly CategoryDef[], category: Category, value: string | null): string | null {
  if (!categories.some((candidate) => candidate.id === category)) {
    invalid(`"${category}" is not a category. Pick one from the list.`);
  }
  const subCategory = resolveSubCategory(categories, category, value);
  if (subCategory === undefined) {
    invalid(`"${value}" is not a sub-category of ${category}. Pick one from the list.`);
  }
  return subCategory;
}

/** The item with its Hebrew label set, removed (empty) or kept (undefined). */
function withHebrew<T extends { labelHe?: string }>(item: T, labelHe: string | undefined): T {
  if (labelHe === undefined) {
    return item;
  }
  const { labelHe: _previous, ...rest } = item;
  return (labelHe ? { ...rest, labelHe } : rest) as T;
}

/** Whether another item (not `except`) already has the Hebrew label, ignoring case and spacing. */
const hebrewTaken = (items: readonly { id: string; labelHe?: string }[], labelHe: string | undefined, except?: string): boolean =>
  !!labelHe && items.some((item) => item.id !== except && item.labelHe !== undefined && loose(item.labelHe) === loose(labelHe));

type ListEdit = Extract<EditCategoriesRequest, { action: 'addSubCategory' | 'renameSubCategory' | 'updateCategory' | 'addCategory' }>;

/**
 * The list after adding a category or a sub-category, renaming a sub-category, or updating
 * a category's label and description. Labels stay unique (ignoring case and spacing) among
 * a category's sub-categories and among the categories. A new sub-category's id is its
 * label, a new category's is made from its label (categoryIdFor), each unique against the
 * ids in use; a renamed one keeps its id. Hebrew labels stay unique the same way.
 */
export function applyListEdit(doc: CategoriesDoc, request: ListEdit): CategoriesDoc {
  if (request.action === 'addCategory') {
    if (doc.categories.some((other) => loose(other.label) === loose(request.label))) {
      throw new RequestError('already-exists', `A category is already named "${request.label}".`);
    }
    if (hebrewTaken(doc.categories, request.labelHe)) {
      throw new RequestError('already-exists', `A category is already named "${request.labelHe}" in Hebrew.`);
    }
    if (doc.categories.length >= MAX_CATEGORIES) {
      throw new RequestError('failed-precondition', `The list holds at most ${MAX_CATEGORIES} categories.`);
    }
    const id = categoryIdFor(
      request.label,
      doc.categories.map((category) => category.id)
    );
    return {
      categories: [
        ...doc.categories,
        withHebrew<CategoryDef>(
          { id, label: request.label, description: request.description, subCategories: [], ...(request.excludeFromTotals ? { excludeFromTotals: true as const } : {}) },
          request.labelHe
        )
      ]
    };
  }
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
  const subNamedInHebrew = (labelHe: string | undefined, except?: string) => {
    if (hebrewTaken(target.subCategories, labelHe, except)) {
      throw new RequestError('already-exists', `${target.label} already has "${labelHe}" in Hebrew.`);
    }
  };

  if (request.action === 'updateCategory') {
    if (doc.categories.some((other) => other !== target && loose(other.label) === loose(request.label))) {
      throw new RequestError('already-exists', `A category is already named "${request.label}".`);
    }
    if (hebrewTaken(doc.categories, request.labelHe, target.id)) {
      throw new RequestError('already-exists', `A category is already named "${request.labelHe}" in Hebrew.`);
    }
    const updated = withHebrew({ ...target, label: request.label, description: request.description }, request.labelHe);
    if (request.excludeFromTotals === undefined) {
      return replace(updated);
    }
    // Firestore refuses undefined fields, so an unset flag is dropped rather than set to undefined.
    const { excludeFromTotals: _previous, ...rest } = updated;
    return replace({ ...rest, ...(request.excludeFromTotals ? { excludeFromTotals: true } : {}) });
  }
  if (request.action === 'addSubCategory') {
    if (subNamed(request.label)) {
      throw new RequestError('already-exists', `${target.label} already has "${request.label}".`);
    }
    subNamedInHebrew(request.labelHe);
    let id = request.label;
    for (let n = 2; target.subCategories.some((sub) => sub.id === id); n += 1) {
      id = `${request.label} (${n})`;
    }
    return replace({ ...target, subCategories: [...target.subCategories, withHebrew<SubCategoryDef>({ id, label: request.label }, request.labelHe)].sort(byLabel) });
  }
  if (!target.subCategories.some((sub) => sub.id === request.subCategory)) {
    throw new RequestError('not-found', `"${request.subCategory}" is not in ${target.label}.`);
  }
  if (subNamed(request.label, request.subCategory)) {
    throw new RequestError('already-exists', `${target.label} already has "${request.label}".`);
  }
  subNamedInHebrew(request.labelHe, request.subCategory);
  return replace({
    ...target,
    subCategories: target.subCategories
      .map((sub) => (sub.id === request.subCategory ? withHebrew({ ...sub, label: request.label }, request.labelHe) : sub))
      .sort(byLabel)
  });
}

