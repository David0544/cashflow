import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useLanguage } from '../i18n/LanguageProvider.js';
import { localizedCategories } from '../i18n/language.js';
import { useCategories } from './useCategories.js';

type CategoryList = ReturnType<typeof useCategories>;

const CategoriesContext = createContext<CategoryList | undefined>(undefined);

/**
 * Loads the categories list (ADR-016) once for the whole app, so every screen shows the
 * same labels and a renamed category changes everywhere at once. `categories` carries the
 * names in the user's language (ADR-023); `doc` stays as stored, for editing.
 */
export function CategoriesProvider({ children }: { children: ReactNode }) {
  const list = useCategories();
  const { language } = useLanguage();
  const categories = useMemo(() => localizedCategories(list.categories, language), [list.categories, language]);
  return <CategoriesContext.Provider value={{ ...list, categories }}>{children}</CategoriesContext.Provider>;
}

/** The shared categories list and its edit actions; only inside CategoriesProvider. */
export function useCategoryList(): CategoryList {
  const list = useContext(CategoriesContext);
  if (!list) {
    throw new Error('useCategoryList needs a CategoriesProvider above it.');
  }
  return list;
}
