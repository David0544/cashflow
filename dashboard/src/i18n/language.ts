// Pure language rules: which language to show, its direction, and a category's name in it.
// No Firebase or React imports, so it is unit-tested in Node.
import type { CategoryDef } from '../../../functions/src/categorization/api.js';
import { LANGUAGES, type Language } from '../../../functions/src/preferences/api.js';

export type { Language };

export const isLanguage = (value: unknown): value is Language => (LANGUAGES as readonly unknown[]).includes(value);

/** Hebrew reads right-to-left. */
export const directionOf = (language: Language): 'ltr' | 'rtl' => (language === 'he' ? 'rtl' : 'ltr');

/** The first of the browser's languages the dashboard speaks ("he-IL" → he); else English. */
export function languageFromBrowser(languages: readonly string[]): Language {
  for (const tag of languages) {
    const base = tag.toLowerCase().split('-')[0];
    // "iw" is Hebrew's old code, which some browsers still send.
    const language = base === 'iw' ? 'he' : base;
    if (isLanguage(language)) {
      return language;
    }
  }
  return 'en';
}

/**
 * The language to show: the one saved on the server wins, then this browser's copy of it
 * (so a reload does not flash English before the server answers), then the browser's.
 */
export function pickLanguage(saved: unknown, cached: unknown, browser: readonly string[]): Language {
  if (isLanguage(saved)) {
    return saved;
  }
  return isLanguage(cached) ? cached : languageFromBrowser(browser);
}

/** A category's or sub-category's name in the language: the Hebrew one when set, else `label`. */
export const labelIn = (item: { label: string; labelHe?: string }, language: Language): string =>
  (language === 'he' && item.labelHe) || item.label;

/**
 * The list as screens show it: each category's and sub-category's `label` in the language,
 * sub-categories sorted by it. Ids are unchanged, so picking from it is safe; edits read
 * the stored list instead.
 */
export function localizedCategories(categories: readonly CategoryDef[], language: Language): readonly CategoryDef[] {
  if (language === 'en') {
    return categories;
  }
  return categories.map((category) => ({
    ...category,
    label: labelIn(category, language),
    subCategories: category.subCategories
      .map((sub) => ({ ...sub, label: labelIn(sub, language) }))
      .sort((a, b) => a.label.localeCompare(b.label, language))
  }));
}

/** Up to two initials for the avatar: "Dana Levi" → "DL", "dana@x.com" → "D". */
export function initialsOf(name: string): string {
  const words = name.split('@')[0]!.split(/[\s._-]+/).filter(Boolean);
  return words
    .slice(0, 2)
    .map((word) => word[0]!.toUpperCase())
    .join('');
}
