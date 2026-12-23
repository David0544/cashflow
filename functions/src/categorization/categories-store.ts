// Where the categories list (ADR-016) lives, for every function that reads or writes it.
import type { Firestore } from 'firebase-admin/firestore';
import { CATEGORIES_DOC, NAME_MAP_COLLECTION, type CategoriesDoc, type CategoryDef } from './api.js';
import { categoriesOf } from './categories.js';

export const categoriesRef = (db: Firestore) => db.collection(NAME_MAP_COLLECTION).doc(CATEGORIES_DOC);

/** The list as stored, or the built-in categories while there is none. */
export async function readCategories(db: Firestore): Promise<readonly CategoryDef[]> {
  return categoriesOf((await categoriesRef(db).get()).data() as CategoriesDoc | undefined);
}
