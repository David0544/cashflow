// The only module that touches category rules and manual categories: a live read of the
// live rule set (admins, firestore.rules) and the admin-only categorization functions.
// Transactions come through home/home-service.ts.
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  CATEGORIZATION_FUNCTIONS,
  LIVE_RULE_SET,
  RULE_SETS_COLLECTION,
  type ApplyRulesRequest,
  type ApplyRulesResponse,
  type CategorizeWithAiRequest,
  type CategorizeWithAiResponse,
  type ProposeRuleChangesRequest,
  type ProposeRuleChangesResponse,
  type RuleSetDoc,
  type SetManualCategoryRequest
} from '../../../functions/src/categorization/api.js';
import { firestore, functions } from '../firebase/app.js';

/** Calls `onChange` with the live rule set (version 0 and no rules before the first Apply), on every change. */
export function watchLiveRules(onChange: (live: RuleSetDoc) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(
    doc(firestore, RULE_SETS_COLLECTION, LIVE_RULE_SET),
    (snapshot) =>
      onChange(snapshot.exists() ? (snapshot.data() as RuleSetDoc) : { version: 0, rules: [], updatedAtIso: '', updatedBy: null }),
    onError
  );
}

/**
 * Publishes rules as the next live version and recomputes every transaction's shown
 * category. Refused when the live version is no longer `baseVersion`.
 */
export async function applyRules(request: ApplyRulesRequest): Promise<ApplyRulesResponse> {
  return (await httpsCallable<ApplyRulesRequest, ApplyRulesResponse>(functions, CATEGORIZATION_FUNCTIONS.applyRules, { timeout: 300_000 })(request))
    .data;
}

/** Sets a transaction's manual category; null or the AI's own answer removes it. */
export async function setManualCategory(request: SetManualCategoryRequest): Promise<void> {
  await httpsCallable<SetManualCategoryRequest, void>(functions, CATEGORIZATION_FUNCTIONS.setManualCategory)(request);
}

/** Asks the model for up to MAX_AI_TRANSACTIONS transactions' categories; answers land in `ai`. */
export async function categorizeWithAi(transactionIds: string[]): Promise<CategorizeWithAiResponse> {
  return (
    await httpsCallable<CategorizeWithAiRequest, CategorizeWithAiResponse>(functions, CATEGORIZATION_FUNCTIONS.categorizeWithAi, {
      timeout: 300_000
    })({ transactionIds })
  ).data;
}

/** Asks the model for rule operations that fix the mismatches; nothing is stored. */
export async function proposeRuleChanges(request: ProposeRuleChangesRequest): Promise<ProposeRuleChangesResponse> {
  return (
    await httpsCallable<ProposeRuleChangesRequest, ProposeRuleChangesResponse>(functions, CATEGORIZATION_FUNCTIONS.proposeRuleChanges, {
      timeout: 120_000
    })(request)
  ).data;
}
