// Categorization (ADR-012): admin-only Apply and manual categories, and the trigger
// that keeps every transaction's shown category (`classification`) derived from its
// manual category, the live rules and the AI's answer.
import '../setup.js';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { RequestError } from '../admin-access.js';
import { adminCallable } from '../admin-callable.js';
import {
  LIVE_RULE_SET,
  RULE_SET_VERSIONS_COLLECTION,
  RULE_SETS_COLLECTION,
  type ApplyRulesResponse,
  type CategorizeWithAiResponse,
  type ProposeRuleChangesResponse,
  type RuleOperation,
  type Classification,
  type RuleSetDoc
} from './api.js';
import { aiFieldFor, categorizeInBatches } from './ai/batches.js';
import type { TransactionInput } from './ai/schemas.js';
import { manualCategoryFor, parseApplyRules, parseCategorizeWithAi, parseProposeRuleChanges, parseSetManualCategory } from './logic.js';
import { compileRules, deriveClassification, sameClassification, type ClassifiableTransaction, type CompiledRules } from './rules.js';

const TRANSACTIONS = 'transactions';
// Firestore caps a batch at 500 writes.
const BATCH_SIZE = 400;

const ruleSets = (db: Firestore) => db.collection(RULE_SETS_COLLECTION);

/** The live rules, compiled; an empty set at version 0 before the first Apply. */
async function loadLiveRules(db: Firestore): Promise<{ compiled: CompiledRules; version: number }> {
  const live = (await ruleSets(db).doc(LIVE_RULE_SET).get()).data() as RuleSetDoc | undefined;
  return { compiled: compileRules(live?.rules ?? []), version: live?.version ?? 0 };
}

/** The value to store: the derived classification stamped now, or a delete when there is none. */
function classificationValue(derived: Omit<Classification, 'atIso'> | null) {
  return derived ? { ...derived, atIso: new Date().toISOString() } : FieldValue.delete();
}

/**
 * Admin-only: publishes the rules from the admin's browser as the next live version
 * (kept in rule_set_versions for rollback), then recomputes every transaction's shown
 * category. Refused when the live rules changed since the work started (`baseVersion`),
 * so concurrent admins cannot overwrite each other. Manual categories are never changed.
 */
export const applyRules = adminCallable(
  async (data, callerUid): Promise<ApplyRulesResponse> => {
    const { rules, baseVersion } = parseApplyRules(data);
    const db = getFirestore();
    const version = await db.runTransaction(async (tx) => {
      const live = (await tx.get(ruleSets(db).doc(LIVE_RULE_SET))).data() as RuleSetDoc | undefined;
      const current = live?.version ?? 0;
      if (current !== baseVersion) {
        throw new RequestError(
          'failed-precondition',
          `The live rules changed (now version ${current}) since you started from version ${baseVersion}. Load the live rules and evaluate again.`
        );
      }
      const applied: RuleSetDoc = { version: current + 1, rules, updatedAtIso: new Date().toISOString(), updatedBy: callerUid };
      tx.set(ruleSets(db).doc(LIVE_RULE_SET), applied);
      tx.set(db.collection(RULE_SET_VERSIONS_COLLECTION).doc(String(applied.version)), applied);
      return applied.version;
    });

    const { compiled } = await loadLiveRules(db);
    const snapshot = await db.collection(TRANSACTIONS).select('description', 'manual', 'ai', 'classification').get();
    const changes = snapshot.docs.flatMap((doc) => {
      const derived = deriveClassification(doc.data() as ClassifiableTransaction, compiled, version);
      return sameClassification(doc.get('classification'), derived) ? [] : [{ ref: doc.ref, derived }];
    });
    for (let start = 0; start < changes.length; start += BATCH_SIZE) {
      const batch = db.batch();
      for (const { ref, derived } of changes.slice(start, start + BATCH_SIZE)) {
        batch.update(ref, { classification: classificationValue(derived) });
      }
      await batch.commit();
    }
    logger.info('Rules applied', { version, transactions: snapshot.size, changed: changes.length, callerUid });
    return { version, changed: changes.length };
  },
  // Recomputing reads every transaction; a few thousand take seconds, not the default minute.
  { timeoutSeconds: 300 }
);

/**
 * Admin-only: sets or removes a transaction's manual category. Choosing the AI's own
 * answer removes it. The trigger below updates the shown category.
 */
export const setManualCategory = adminCallable(async (data, callerUid): Promise<void> => {
  const { transactionId, category } = parseSetManualCategory(data);
  const ref = getFirestore().collection(TRANSACTIONS).doc(transactionId);
  const snapshot = await ref.get();
  if (!snapshot.exists) {
    throw new RequestError('not-found', 'That transaction no longer exists.');
  }
  const manual = manualCategoryFor(category, snapshot.get('ai.category'));
  await ref.update({
    manual: manual ? { category: manual, setBy: callerUid, setAtIso: new Date().toISOString() } : FieldValue.delete()
  });
  logger.info('Manual category set', { transactionId, category: manual, callerUid });
});

// Transactions per model call, and calls at once: small enough that a failed call loses
// little, few enough to stay clear of Vertex quotas.
const AI_BATCH_SIZE = 25;
const AI_CONCURRENCY = 2;

/**
 * Admin-only: asks the model for the selected transactions' categories and stores each
 * answer in `ai` (replacing an older one). The trigger then updates the shown category,
 * where the answer counts only if no manual category or rule applies. Only the date,
 * description, memo, amount and currency are sent (ADR-007).
 */
export const categorizeWithAi = adminCallable(
  async (data, callerUid): Promise<CategorizeWithAiResponse> => {
    const ids = parseCategorizeWithAi(data);
    const db = getFirestore();
    const snapshots = await db.getAll(...ids.map((id) => db.collection(TRANSACTIONS).doc(id)));
    const found = snapshots.filter((snapshot) => snapshot.exists);
    const inputs: TransactionInput[] = found.map((snapshot) => ({
      id: snapshot.id,
      date: String(snapshot.get('date') ?? ''),
      description: String(snapshot.get('description') ?? ''),
      memo: String(snapshot.get('memo') ?? ''),
      signedAmount: Number(snapshot.get('signedAmount') ?? 0),
      currency: String(snapshot.get('chargedCurrency') ?? 'ILS')
    }));

    // Loaded here, not at the top: Genkit and the Vertex client would slow every other
    // function's cold start.
    const { categorizeFlow, MODEL_NAME } = await import('./ai/genkit.js');
    const outcome = await categorizeInBatches(inputs, (batch) => categorizeFlow({ transactions: batch }), {
      batchSize: AI_BATCH_SIZE,
      concurrency: AI_CONCURRENCY
    });

    const now = new Date();
    for (let start = 0; start < outcome.categorizations.length; start += BATCH_SIZE) {
      const batch = db.batch();
      for (const answer of outcome.categorizations.slice(start, start + BATCH_SIZE)) {
        batch.update(db.collection(TRANSACTIONS).doc(answer.id), { ai: aiFieldFor(answer, MODEL_NAME, now) });
      }
      await batch.commit();
    }

    const response: CategorizeWithAiResponse = {
      model: MODEL_NAME,
      categorized: outcome.categorizations.length,
      missingIds: outcome.missingIds,
      failedIds: outcome.failedIds,
      notFoundIds: snapshots.filter((snapshot) => !snapshot.exists).map((snapshot) => snapshot.id)
    };
    logger.info('Categorized with AI', { ...response, errors: outcome.errors, callerUid });
    return response;
  },
  // A model call takes seconds; 100 transactions are 4 calls, 2 at a time.
  { timeoutSeconds: 300, memory: '512MiB' }
);

/**
 * Admin-only: the model proposes rule operations (add, change, delete) for the selected
 * transactions the table's rules get wrong. Nothing is stored: the dashboard applies them
 * to its local table for review, and Evaluate scores them (ADR-012). Only descriptions
 * and categories are sent, no amounts, dates or accounts.
 */
export const proposeRuleChanges = adminCallable(
  async (data, callerUid): Promise<ProposeRuleChangesResponse> => {
    const request = parseProposeRuleChanges(data);
    const { adjustFlow, MODEL_NAME } = await import('./ai/genkit.js');
    const { operations, dropped } = (await adjustFlow(request)) as { operations: RuleOperation[]; dropped: number };
    const counts = { add: 0, change: 0, delete: 0 };
    operations.forEach((op) => (counts[op.action] += 1));
    logger.info('Rule changes proposed', { ...counts, dropped, mismatches: request.mismatches.length, callerUid });
    return { model: MODEL_NAME, operations, dropped };
  },
  { timeoutSeconds: 120, memory: '512MiB' }
);

/**
 * On every transaction write (scrape, AI, manual, Apply): derives the shown category and
 * writes it only when it differs, so its own write ends the chain on the next run. Reads
 * the live rules each time instead of caching them, so a write right after an Apply
 * never derives from the old version.
 */
export const classifyTransaction = onDocumentWritten(`${TRANSACTIONS}/{transactionId}`, async (event) => {
  const after = event.data?.after;
  if (!after?.exists) {
    return;
  }
  const db = getFirestore();
  const { compiled, version } = await loadLiveRules(db);
  const derived = deriveClassification(after.data() as ClassifiableTransaction, compiled, version);
  if (sameClassification(after.get('classification'), derived)) {
    return;
  }
  try {
    await after.ref.update({ classification: classificationValue(derived) });
  } catch (error) {
    // Deleted since the event (a stale pending row): nothing left to classify.
    if ((error as { code?: number }).code !== 5) {
      throw error;
    }
  }
});
