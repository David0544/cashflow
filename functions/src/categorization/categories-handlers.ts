// Admins' changes to the categories list (ADR-016), `settings/categories`. categories.ts
// decides; this module reads and writes.
import '../setup.js';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { RequestError } from '../admin-access.js';
import { adminCallable } from '../admin-callable.js';
import {
  NAME_MAP_COLLECTION,
  NAME_MAP_DOC,
  type CategoriesDoc,
  type EditCategoriesRequest,
  type EditCategoriesResponse,
  type NameMapDoc
} from './api.js';
import {
  applyListEdit,
  categoriesOf,
  categoryUsage,
  parseEditCategories,
  planSubCategoryMove,
  resolveSubCategory,
  subCategoryUsage,
  withoutCategory,
  withoutSubCategory
} from './categories.js';
import { categoriesRef, readCategories } from './categories-store.js';
import { currentClassification, type NameMap } from './names.js';
import { writeUpdates } from './write-updates.js';

const nameMapRef = (db: Firestore) => db.collection(NAME_MAP_COLLECTION).doc(NAME_MAP_DOC);
const namesOf = (data: unknown): NameMap => (data as NameMapDoc | undefined)?.names ?? {};

/** Every transaction's id and classification; only that field is read. */
async function readClassified(db: Firestore) {
  const snapshot = await db.collection('transactions').select('classification').get();
  return snapshot.docs.map((doc) => ({ id: doc.id, classification: currentClassification(doc.get('classification')) }));
}

/**
 * Moves every rule and transaction of a sub-category to another one of the same category
 * (or to none). The map is written first, in a transaction, so a failed transaction
 * rewrite can be retried by moving again.
 */
async function moveSubCategory(db: Firestore, request: Extract<EditCategoriesRequest, { action: 'moveSubCategory' }>): Promise<EditCategoriesResponse> {
  const categories = await readCategories(db);
  if (request.to !== null && resolveSubCategory(categories, request.category, request.to) !== request.to) {
    throw new RequestError('invalid-argument', `"${request.to}" is not a sub-category of ${request.category}.`);
  }
  const rules = await db.runTransaction(async (transaction) => {
    const plan = planSubCategoryMove(namesOf((await transaction.get(nameMapRef(db))).data()), [], request);
    if (plan.rules > 0) {
      transaction.set(nameMapRef(db), { names: plan.names } satisfies NameMapDoc);
    }
    return plan.rules;
  });
  const { writes } = planSubCategoryMove({}, await readClassified(db), request);
  const transactions = await writeUpdates(db, writes);
  return { rules, transactions };
}

/**
 * Removes a sub-category from the list, refused while a rule or transaction uses it. A run
 * that picks it in the moment between the check and the write leaves an unlisted value,
 * which the table shows and a move fixes.
 */
async function removeSubCategory(db: Firestore, request: Extract<EditCategoriesRequest, { action: 'removeSubCategory' }>): Promise<EditCategoriesResponse> {
  const [names, transactions] = await Promise.all([nameMapRef(db).get(), readClassified(db)]);
  const usage = subCategoryUsage(namesOf(names.data()), transactions, request.category, request.subCategory);
  if (usage.rules > 0 || usage.transactions > 0) {
    throw new RequestError(
      'failed-precondition',
      `"${request.subCategory}" is still used by ${usage.rules} rules and ${usage.transactions} transactions. Move them first.`
    );
  }
  await db.runTransaction(async (transaction) => {
    const doc = (await transaction.get(categoriesRef(db))).data() as CategoriesDoc | undefined;
    const next = doc && withoutSubCategory(doc, request.category, request.subCategory);
    if (!next) {
      throw new RequestError('not-found', `"${request.subCategory}" is not in the list.`);
    }
    transaction.set(categoriesRef(db), next);
  });
  return { rules: 0, transactions: 0 };
}

/**
 * Removes a category from the list (ADR-019), refused while a rule, a memo condition or a
 * transaction uses it, and for the AI's fallback. As with a sub-category, a run that picks
 * it in the moment between the check and the write leaves an unlisted value.
 */
async function removeCategory(db: Firestore, request: Extract<EditCategoriesRequest, { action: 'removeCategory' }>): Promise<EditCategoriesResponse> {
  const [names, transactions] = await Promise.all([nameMapRef(db).get(), readClassified(db)]);
  const usage = categoryUsage(namesOf(names.data()), transactions, request.category);
  if (usage.rules > 0 || usage.transactions > 0) {
    throw new RequestError(
      'failed-precondition',
      `This category is still used by ${usage.rules} rules and ${usage.transactions} transactions. Move them to another category first.`
    );
  }
  await db.runTransaction(async (transaction) => {
    const stored = (await transaction.get(categoriesRef(db))).data() as CategoriesDoc | undefined;
    const next = withoutCategory({ categories: [...categoriesOf(stored)] }, request.category);
    if (!next) {
      throw new RequestError('not-found', `"${request.category}" is not a category that can be removed.`);
    }
    transaction.set(categoriesRef(db), next);
  });
  return { rules: 0, transactions: 0 };
}

/** Adds, renames or updates in the list itself, in a transaction; no stored data changes. */
async function editList(db: Firestore, request: Parameters<typeof applyListEdit>[1]): Promise<EditCategoriesResponse> {
  await db.runTransaction(async (transaction) => {
    const stored = (await transaction.get(categoriesRef(db))).data() as CategoriesDoc | undefined;
    transaction.set(categoriesRef(db), applyListEdit({ categories: [...categoriesOf(stored)] }, request));
  });
  return { rules: 0, transactions: 0 };
}

/**
 * Admin-only changes to the categories list (ADR-016, ADR-019): move a sub-category's data,
 * remove an unused one, add one, rename one, update a category's label and description, or
 * add a category or remove an unused one.
 */
export const editCategories = adminCallable(
  async (data, callerUid): Promise<EditCategoriesResponse> => {
    const request = parseEditCategories(data);
    const db = getFirestore();
    const response =
      request.action === 'moveSubCategory'
        ? await moveSubCategory(db, request)
        : request.action === 'removeSubCategory'
          ? await removeSubCategory(db, request)
          : request.action === 'removeCategory'
            ? await removeCategory(db, request)
            : await editList(db, request);
    logger.info('Categories edited', { ...request, ...response, callerUid });
    return response;
  },
  { timeoutSeconds: 300 }
);
