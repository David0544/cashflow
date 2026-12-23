import { useEffect, useState } from 'react';
import type { CategoriesDoc } from '../../../functions/src/categorization/api.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { plural } from '../format.js';
import * as service from './transactions-service.js';

/**
 * The categories list (ADR-016), live: `doc` is undefined while there is none, and
 * `loaded` tells that apart from not read yet. `importList` creates it from the data.
 */
export function useCategories() {
  const [doc, setDoc] = useState<CategoriesDoc>();
  const [loaded, setLoaded] = useState(false);
  const [importing, setImporting] = useState(false);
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
          setError(describeListenError('the categories', failure));
        }
      ),
    []
  );

  const importList = async () => {
    setImporting(true);
    setError(undefined);
    setMessage(undefined);
    try {
      const { added } = await service.importCategories();
      setMessage(`Categories imported with ${plural(added, 'sub-category', 'sub-categories')}.`);
    } catch (caught) {
      setError(describeCallError(caught));
    } finally {
      setImporting(false);
    }
  };

  return { doc, loaded, importing, error, message, importList };
}
