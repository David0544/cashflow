// The only module that touches the name map and the categorization functions (ADR-013).
// Transactions and accounts come through home/home-service.ts.
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  CATEGORIZATION_FUNCTIONS,
  NAME_MAP_COLLECTION,
  NAME_MAP_DOC,
  type CategorizeResponse,
  type CategorizeSelectedRequest,
  type NameMapDoc,
  type SetCategoryRequest,
  type SetAskEachTimeRequest,
  type UpdateResponse
} from '../../../functions/src/categorization/api.js';
import { firestore, functions } from '../firebase/app.js';
import type { NameMap } from './transactions-view.js';

/** Calls `onChange` with the name map (admins only, firestore.rules), now and on every change. */
export function watchNameMap(onChange: (names: NameMap) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(
    doc(firestore, NAME_MAP_COLLECTION, NAME_MAP_DOC),
    (snapshot) => onChange((snapshot.data() as NameMapDoc | undefined)?.names ?? {}),
    onError
  );
}

/** The row's dropdown: the name's category, or this transaction's for an ask-each-time name. */
export async function setCategory(request: SetCategoryRequest): Promise<UpdateResponse> {
  return (await httpsCallable<SetCategoryRequest, UpdateResponse>(functions, CATEGORIZATION_FUNCTIONS.setCategory)(request)).data;
}

/** The row's "Ask each time" checkbox, with the choice for past transactions. */
export async function setAskEachTime(request: SetAskEachTimeRequest): Promise<UpdateResponse> {
  return (await httpsCallable<SetAskEachTimeRequest, UpdateResponse>(functions, CATEGORIZATION_FUNCTIONS.setAskEachTime)(request)).data;
}

/** Categorizes the selected transactions as if new; unknown names go to the model. */
export async function categorizeSelected(transactionIds: string[]): Promise<CategorizeResponse> {
  return (
    await httpsCallable<CategorizeSelectedRequest, CategorizeResponse>(functions, CATEGORIZATION_FUNCTIONS.categorizeSelected, { timeout: 540_000 })({
      transactionIds
    })
  ).data;
}
