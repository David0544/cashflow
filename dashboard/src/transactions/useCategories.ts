import { useEffect, useState } from 'react';
import { DEFAULT_CATEGORIES, type CategoriesDoc, type EditCategoriesRequest } from '../../../functions/src/categorization/api.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { useLanguage, useT } from '../i18n/LanguageProvider.js';
import { describeEditCategories } from './categories-view.js';
import * as service from './transactions-service.js';

/**
 * The categories list (ADR-016), live: `doc` is undefined while there is none, and
 * `loaded` tells that apart from not read yet; `categories` is the list to show either
 * way. `edit` moves or removes a sub-category.
 */
export function useCategories() {
  const errors = useT().errors;
  const { language } = useLanguage();
  const m = useT().categorization;
  const [doc, setDoc] = useState<CategoriesDoc>();
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  useEffect(
    () =>
      service.watchCategories(
        (next) => {
          setDoc(next);
          setLoaded(true);
        },
        (failure) => {
          console.error('Categories listener failed:', failure);
          setError(describeListenError('categories', failure, errors));
        }
      ),
    []
  );

  /** Runs one call: clears the last result, then shows its message or error. */
  const run = async (call: () => Promise<string>) => {
    setBusy(true);
    setError(undefined);
    setMessage(undefined);
    try {
      setMessage(await call());
    } catch (caught) {
      setError(describeCallError(caught, errors));
    } finally {
      setBusy(false);
    }
  };

  return {
    doc,
    categories: doc?.categories ?? DEFAULT_CATEGORIES,
    loaded,
    busy,
    error,
    message,
    edit: (request: EditCategoriesRequest) => run(async () => describeEditCategories(request, await service.editCategories(request), m, language))
  };
}
