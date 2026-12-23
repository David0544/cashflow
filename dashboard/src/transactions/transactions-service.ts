// The only module that calls the categorization functions (ADR-013). Transactions and
// accounts come through home/home-service.ts.
import { httpsCallable } from 'firebase/functions';
import {
  CATEGORIZATION_FUNCTIONS,
  type CategorizeResponse,
  type CategorizeSelectedRequest,
  type ResetCategoryRequest,
  type SetCategoryRequest,
  type SetCategoryResponse
} from '../../../functions/src/categorization/api.js';
import { functions } from '../firebase/app.js';

/** Sets the selected transactions to one category manually. */
export async function setCategory(request: SetCategoryRequest): Promise<SetCategoryResponse> {
  return (await httpsCallable<SetCategoryRequest, SetCategoryResponse>(functions, CATEGORIZATION_FUNCTIONS.setCategory)(request)).data;
}

/** Resets the selected transactions to not categorized. */
export async function resetCategory(request: ResetCategoryRequest): Promise<SetCategoryResponse> {
  return (await httpsCallable<ResetCategoryRequest, SetCategoryResponse>(functions, CATEGORIZATION_FUNCTIONS.resetCategory)(request)).data;
}

/** Categorizes the selected transactions as if new; unknown names go to the model. */
export async function categorizeSelected(request: CategorizeSelectedRequest): Promise<CategorizeResponse> {
  return (await httpsCallable<CategorizeSelectedRequest, CategorizeResponse>(functions, CATEGORIZATION_FUNCTIONS.categorizeSelected, { timeout: 540_000 })(request)).data;
}
