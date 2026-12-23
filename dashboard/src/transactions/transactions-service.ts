// The only module that calls the categorization functions and reads the name map
// (ADR-013, ADR-015). Transactions and accounts come through home/home-service.ts.
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  CATEGORIZATION_FUNCTIONS,
  NAME_MAP_COLLECTION,
  NAME_MAP_DOC,
  type EditRulesRequest,
  type EditRulesResponse,
  type NameMapDoc,
  type CategorizeResponse,
  type CategorizeSelectedRequest,
  type ResetCategoryRequest,
  type SetCategoryRequest,
  type SetCategoryResponse
} from '../../../functions/src/categorization/api.js';
import type { NameMap } from '../../../functions/src/categorization/names.js';
import { firestore, functions } from '../firebase/app.js';

/** Sets the selected transactions to one category manually. */
export async function setCategory(request: SetCategoryRequest): Promise<SetCategoryResponse> {
  return (await httpsCallable<SetCategoryRequest, SetCategoryResponse>(functions, CATEGORIZATION_FUNCTIONS.setCategory)(request)).data;
}

/** The name map as it is now, for "Edit rules" (admins may read it: firestore.rules). */
export async function readNameMap(): Promise<NameMap> {
  const snapshot = await getDoc(doc(firestore, NAME_MAP_COLLECTION, NAME_MAP_DOC));
  return (snapshot.data() as NameMapDoc | undefined)?.names ?? {};
}

/** Saves "Edit rules": the map's entries, and the transactions each edit reaches. */
export async function editRules(request: EditRulesRequest): Promise<EditRulesResponse> {
  return (await httpsCallable<EditRulesRequest, EditRulesResponse>(functions, CATEGORIZATION_FUNCTIONS.editRules, { timeout: 540_000 })(request)).data;
}

/** Resets the selected transactions to not categorized. */
export async function resetCategory(request: ResetCategoryRequest): Promise<SetCategoryResponse> {
  return (await httpsCallable<ResetCategoryRequest, SetCategoryResponse>(functions, CATEGORIZATION_FUNCTIONS.resetCategory)(request)).data;
}

/** Categorizes the selected transactions as if new; unknown names go to the model. */
export async function categorizeSelected(request: CategorizeSelectedRequest): Promise<CategorizeResponse> {
  return (await httpsCallable<CategorizeSelectedRequest, CategorizeResponse>(functions, CATEGORIZATION_FUNCTIONS.categorizeSelected, { timeout: 540_000 })(request)).data;
}
