// The categories list (ADR-016), `settings/categories`: imported once from the data, then
// kept in step with the name map. categories.ts decides what to add; this module reads and
// writes.
import '../setup.js';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { adminCallable } from '../admin-callable.js';
import { CATEGORIES_DOC, NAME_MAP_COLLECTION, NAME_MAP_DOC, type CategoriesDoc, type ImportCategoriesResponse, type NameMapDoc } from './api.js';
import { subCategoriesInUse, withSubCategories, type SubCategoryUse } from './categories.js';
import type { NameMap } from './names.js';

const categoriesRef = (db: Firestore) => db.collection(NAME_MAP_COLLECTION).doc(CATEGORIES_DOC);
const namesOf = (data: unknown): NameMap => (data as NameMapDoc | undefined)?.names ?? {};

type StoredClassification = { category: unknown; subCategory: unknown } | undefined;

/** Every transaction's classification as stored; only that field is read. */
async function readClassifications(db: Firestore): Promise<StoredClassification[]> {
  const snapshot = await db.collection('transactions').select('classification').get();
  return snapshot.docs.map((doc) => doc.get('classification') as StoredClassification);
}

const readNames = async (db: Firestore): Promise<NameMap> =>
  namesOf((await db.collection(NAME_MAP_COLLECTION).doc(NAME_MAP_DOC).get()).data());

/**
 * Adds the sub-categories in `uses` that the list lacks, creating the list from the
 * built-in categories when there is none. In a transaction, so two writers never drop
 * each other's additions. Returns how many it added.
 */
async function addSubCategories(db: Firestore, uses: readonly SubCategoryUse[]): Promise<number> {
  return db.runTransaction(async (transaction) => {
    const snapshot = await transaction.get(categoriesRef(db));
    const { doc, added, changed } = withSubCategories(snapshot.data() as CategoriesDoc | undefined, uses);
    if (changed) {
      transaction.set(categoriesRef(db), doc);
    }
    return added;
  });
}

/** Every sub-category the name map and the transactions use. */
async function allUses(db: Firestore): Promise<SubCategoryUse[]> {
  const [names, classifications] = await Promise.all([readNames(db), readClassifications(db)]);
  return subCategoriesInUse(names, classifications);
}

/**
 * Admin-only: creates the list, or completes it, from every sub-category the name map and
 * the transactions use. The Categorization tab offers it while there is no list.
 */
export const importCategories = adminCallable(async (_data, callerUid): Promise<ImportCategoriesResponse> => {
  const db = getFirestore();
  const added = await addSubCategories(db, await allUses(db));
  logger.info('Categories imported', { added, callerUid });
  return { added };
});

/**
 * Until sub-categories become a fixed list (ADR-016's next step), the AI and "Edit rules"
 * can still write new ones as free text: each write to the name map adds them to the list.
 * Before the list exists it imports everything, transactions included.
 */
export const syncCategories = onDocumentWritten(`${NAME_MAP_COLLECTION}/${NAME_MAP_DOC}`, async (event) => {
  const db = getFirestore();
  const exists = (await categoriesRef(db).get()).exists;
  const uses = exists ? subCategoriesInUse(namesOf(event.data?.after.data())) : await allUses(db);
  const added = await addSubCategories(db, uses);
  if (added > 0) {
    logger.info('Sub-categories added to the list', { added, imported: !exists });
  }
});
