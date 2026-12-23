// The only module that calls the categorization functions (ADR-013). Transactions and
// accounts come through home/home-service.ts.
import { httpsCallable } from 'firebase/functions';
import {
  CATEGORIZATION_FUNCTIONS,
  type CategorizeResponse,
  type CategorizeSelectedRequest,
  type SetCategoryRequest
} from '../../../functions/src/categorization/api.js';
import { functions } from '../firebase/app.js';

/** The row's dropdown: sets that transaction's category manually. */
export async function setCategory(request: SetCategoryRequest): Promise<void> {
  await httpsCallable<SetCategoryRequest, void>(functions, CATEGORIZATION_FUNCTIONS.setCategory)(request);
}

/** Categorizes the selected transactions as if new; unknown names go to the model. */
export async function categorizeSelected(request: CategorizeSelectedRequest): Promise<CategorizeResponse> {
  return (await httpsCallable<CategorizeSelectedRequest, CategorizeResponse>(functions, CATEGORIZATION_FUNCTIONS.categorizeSelected, { timeout: 540_000 })(request)).data;
}
