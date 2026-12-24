// The only module that calls the categorization and note functions and reads the name map
// and the categories list (ADR-013, ADR-015, ADR-016). Transactions and accounts come through home/home-service.ts.
import { doc, getDoc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  CATEGORIES_DOC,
  CATEGORIZATION_FUNCTIONS,
  NAME_MAP_COLLECTION,
  NAME_MAP_DOC,
  type EditRulesRequest,
  type CategoriesDoc,
  type EditCategoriesRequest,
  type EditCategoriesResponse,
  type EditRulesResponse,
  type NameMapDoc,
  type CategorizeResponse,
  type CategorizeSelectedRequest,
  type ResetCategoryRequest,
  type SetCategoryRequest,
  type SetCategoryResponse
} from '../../../functions/src/categorization/api.js';
import type { NameMap } from '../../../functions/src/categorization/names.js';
import { NOTE_FUNCTIONS, type SetNoteRequest, type SetNoteResponse } from '../../../functions/src/notes/api.js';
import { firestore, functions } from '../firebase/app.js';

/** Sets the selected transactions to one category manually. */
export async function setCategory(request: SetCategoryRequest): Promise<SetCategoryResponse> {
  return (await httpsCallable<SetCategoryRequest, SetCategoryResponse>(functions, CATEGORIZATION_FUNCTIONS.setCategory)(request)).data;
}

const nameMapDoc = () => doc(firestore, NAME_MAP_COLLECTION, NAME_MAP_DOC);
const namesIn = (data: unknown): NameMap => (data as NameMapDoc | undefined)?.names ?? {};

/** The name map as it is now, for "Edit rules" (admins may read it: firestore.rules). */
export async function readNameMap(): Promise<NameMap> {
  return namesIn((await getDoc(nameMapDoc())).data());
}

/** Calls `onChange` with the name map now and after every change, for the Rules tab. */
export function watchNameMap(onChange: (names: NameMap) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(nameMapDoc(), (snapshot) => onChange(namesIn(snapshot.data())), onError);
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

/** Calls `onChange` with the categories list now and after every change; undefined while there is none. */
export function watchCategories(onChange: (doc: CategoriesDoc | undefined) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(doc(firestore, NAME_MAP_COLLECTION, CATEGORIES_DOC), (snapshot) => onChange(snapshot.data() as CategoriesDoc | undefined), onError);
}

/** Moves a sub-category's rules and transactions to another, or removes an unused one. */
export async function editCategories(request: EditCategoriesRequest): Promise<EditCategoriesResponse> {
  return (await httpsCallable<EditCategoriesRequest, EditCategoriesResponse>(functions, CATEGORIZATION_FUNCTIONS.editCategories, { timeout: 300_000 })(request)).data;
}

/** Sets or clears the note of the selected transactions. */
export async function setNote(request: SetNoteRequest): Promise<SetNoteResponse> {
  return (await httpsCallable<SetNoteRequest, SetNoteResponse>(functions, NOTE_FUNCTIONS.setNote)(request)).data;
}
