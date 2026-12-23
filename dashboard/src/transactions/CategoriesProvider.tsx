import { createContext, useContext, type ReactNode } from 'react';
import { useCategories } from './useCategories.js';

type CategoryList = ReturnType<typeof useCategories>;

const CategoriesContext = createContext<CategoryList | undefined>(undefined);

/**
 * Loads the categories list (ADR-016) once for the whole app, so every screen shows the
 * same labels and a renamed category changes everywhere at once.
 */
export function CategoriesProvider({ children }: { children: ReactNode }) {
  return <CategoriesContext.Provider value={useCategories()}>{children}</CategoriesContext.Provider>;
}

/** The shared categories list and its edit actions; only inside CategoriesProvider. */
export function useCategoryList(): CategoryList {
  const list = useContext(CategoriesContext);
  if (!list) {
    throw new Error('useCategoryList needs a CategoriesProvider above it.');
  }
  return list;
}
