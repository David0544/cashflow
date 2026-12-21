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
  type Classification,
  type RuleSetDoc
} from './api.js';
import { manualCategoryFor, parseApplyRules, parseSetManualCategory } from './logic.js';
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
