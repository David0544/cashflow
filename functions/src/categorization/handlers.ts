// Categorization (ADR-013): the post-scrape job and "Categorize selected", which categorize
// transactions from the name map (asking the classifier only about unknown names), and the
// admin-only dropdown that sets one transaction's category manually. names.ts decides;
// this module reads and writes.
import '../setup.js';
import { FieldValue, getFirestore, type Firestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { adminCallable } from '../admin-callable.js';
import { SYSTEM_EVENTS_COLLECTION, type SystemEventDoc } from '../system/api.js';
import { NAME_MAP_COLLECTION, NAME_MAP_DOC, type CategorizeResponse, type EditRulesResponse, type NameMapDoc, type SetCategoryResponse } from './api.js';
import { listedSubCategory, withListedSubCategories } from './categories.js';
import { readCategories } from './categories-store.js';
import { applyRuleEdits, planRuleWrites } from './rules.js';
import { writeUpdates } from './write-updates.js';
import { categorizeEvent, categorizeStartEvent, endsScrapeWithData, parseCategorizeSelected, parseEditRules, parseResetCategory, parseSetCategory, type CategorizeRun } from './logic.js';
import {
  countSources,
  currentClassification,
  isAskEachTime,
  isByUser,
  manualClassification,
  mergeAnswers,
  planAsNew,
  type NameMap,
  type NamedTransaction
} from './names.js';

const TRANSACTIONS = 'transactions';

const nameMapRef = (db: Firestore) => db.collection(NAME_MAP_COLLECTION).doc(NAME_MAP_DOC);
const namesOf = (data: unknown): NameMap => (data as NameMapDoc | undefined)?.names ?? {};

interface StoredTransaction extends NamedTransaction {
  memo: string;
  signedAmount: number;
  currency: string;
}

/** Every transaction, only the fields categorization needs. Fine at personal scale (ADR-007). */
async function readTransactions(db: Firestore): Promise<StoredTransaction[]> {
  const snapshot = await db.collection(TRANSACTIONS).select('description', 'memo', 'signedAmount', 'chargedCurrency', 'classification').get();
  return snapshot.docs.map((doc) => ({
    id: doc.id,
    description: String(doc.get('description') ?? ''),
    memo: String(doc.get('memo') ?? ''),
    signedAmount: Number(doc.get('signedAmount') ?? 0),
    currency: String(doc.get('chargedCurrency') ?? 'ILS'),
    classification: currentClassification(doc.get('classification'))
  }));
}

/**
 * Categorizes the given transactions as if new: known names from the map, the rest
 * through the classifier, whose answers are saved for names still missing. Names it
 * fails on keep what they had, for the next run. Also returns the classifier's errors.
 */
async function categorizeAsNew(db: Firestore, pending: readonly StoredTransaction[]): Promise<{ response: CategorizeResponse; errors: string[] }> {
  const before = namesOf((await nameMapRef(db).get()).data());
  let names = before;
  let plan = planAsNew(pending, names);
  const response: CategorizeResponse = {
    model: null,
    categorized: 0,
    fromMap: 0,
    fromAi: 0,
    needCategory: 0,
    newNames: 0,
    askEachTimeNames: 0,
    failedNames: 0
  };
  let errors: string[] = [];
  logger.info('Categorize: planned', { transactions: pending.length, names: Object.keys(names).length, unknownNames: plan.unknown.size });

  if (plan.unknown.size > 0) {
    // Loaded here: Genkit and the Vertex client would slow every other function's cold start.
    const { aiClassifier } = await import('./ai/genkit.js');
    logger.info('Categorize: AI loaded, classifying', { model: aiClassifier.model, names: plan.unknown.size });
    const samples = [...plan.unknown].map(([name, tx]) => ({
      name,
      description: tx.description,
      memo: tx.memo,
      signedAmount: tx.signedAmount,
      currency: tx.currency
    }));
    const result = await aiClassifier.classify(samples, await readCategories(db));
    const { answers, failed } = result;
    errors = result.errors;
    const added = await db.runTransaction(async (transaction) => {
      const merged = mergeAnswers(namesOf((await transaction.get(nameMapRef(db))).data()), answers);
      if (merged.added.length > 0) {
        transaction.set(nameMapRef(db), { names: merged.names } satisfies NameMapDoc);
      }
      names = merged.names;
      return merged.added;
    });
    plan = planAsNew(pending, names);
    response.model = aiClassifier.model;
    response.newNames = added.length;
    response.askEachTimeNames = added.filter((name) => isAskEachTime(names[name])).length;
    response.failedNames = failed.length;
  }

  Object.assign(response, countSources(pending, before, names));
  logger.info('Categorize: writing', { updates: plan.updates.length });
  response.categorized = await writeUpdates(db, plan.updates);
  return { response, errors };
}

/**
 * Runs categorizeAsNew on the picked transactions and records the run in `system_events`
 * for the System tab: a running record first, so a run stopped at the function timeout
 * still shows, then the outcome in its place, also when the run fails (then rethrows). A
 * run after a scrape that found nothing to categorize leaves no record: most scrapes bring
 * only known rows. A failed record write is logged, never allowed to fail the run.
 */
async function categorizeAndRecord(
  db: Firestore,
  trigger: CategorizeRun['trigger'],
  pick: (all: StoredTransaction[]) => StoredTransaction[]
): Promise<CategorizeResponse> {
  const startedMs = Date.now();
  const doc = db.collection(SYSTEM_EVENTS_COLLECTION).doc();
  const save = async (write: () => Promise<unknown>) => {
    try {
      await write();
    } catch (error) {
      logger.error('Could not record the categorization run', { eventId: doc.id, error: String(error) });
    }
  };
  let considered = 0;
  const record = (run: Omit<CategorizeRun, 'trigger' | 'startedMs' | 'finishedMs' | 'considered'>) =>
    trigger === 'scrape' && considered === 0 && !run.failure
      ? save(() => doc.delete())
      : save(() => doc.set(categorizeEvent({ trigger, startedMs, finishedMs: Date.now(), considered, ...run })));
  await save(() => doc.set(categorizeStartEvent(trigger, startedMs)));
  logger.info('Categorize: started', { trigger, eventId: doc.id });
  try {
    const all = await readTransactions(db);
    const pending = pick(all);
    considered = pending.length;
    logger.info('Categorize: transactions read', { total: all.length, considered });
    const { response, errors } = await categorizeAsNew(db, pending);
    await record({ response, errors });
    return response;
  } catch (error) {
    await record({ errors: [], failure: error instanceof Error ? error.message : String(error) });
    throw error;
  }
}

/**
 * Admin-only: sets the selected transactions to one category, with a listed sub-category
 * or none, manually; nothing else changes. Categorizing skips them afterwards unless
 * asked to reset them.
 */
export const setCategory = adminCallable(async (data, callerUid): Promise<SetCategoryResponse> => {
  const { transactionIds, category, subCategory } = parseSetCategory(data);
  const db = getFirestore();
  const classification = manualClassification(category, listedSubCategory(await readCategories(db), category, subCategory));
  const updated = await writeUpdates(db, transactionIds.map((id) => ({ id, classification })));
  logger.info('Category set manually', { selected: transactionIds.length, updated, category, subCategory: classification.subCategory, callerUid });
  return { updated };
});

/**
 * Admin-only: resets the selected transactions to not categorized by removing their
 * classification, manual ones included. categorizeOnScrapeEnd takes every transaction
 * without one, so the next scrape categorizes them again from the name map.
 */
export const resetCategory = adminCallable(async (data, callerUid): Promise<SetCategoryResponse> => {
  const { transactionIds } = parseResetCategory(data);
  const updated = await writeUpdates(getFirestore(), transactionIds.map((id) => ({ id, classification: FieldValue.delete() })));
  logger.info('Categories reset', { selected: transactionIds.length, updated, callerUid });
  return { updated };
});

// A first run asks about every name (hundreds): batches of 25, four at a time.
const JOB_OPTIONS = { timeoutSeconds: 540, memory: '512MiB' } as const;

/**
 * Admin-only "Edit rules" (ADR-015): changes the edited names' entries in the map (marked
 * as set by an admin), then rewrites the transactions each edit's scope reaches: none,
 * the selected ones of the name, or all of them; rows set manually only when overridden.
 * The map is written first, in a transaction, so a failed rewrite can be retried.
 */
export const editRules = adminCallable(async (data, callerUid): Promise<EditRulesResponse> => {
  const db = getFirestore();
  const request = parseEditRules(data);
  const { transactionIds } = request;
  const edits = withListedSubCategories(await readCategories(db), request.edits);
  await db.runTransaction(async (transaction) => {
    const names = namesOf((await transaction.get(nameMapRef(db))).data());
    transaction.set(nameMapRef(db), { names: applyRuleEdits(names, edits) } satisfies NameMapDoc);
  });
  const reaching = edits.some((edit) => edit.scope !== 'future');
  const writes = reaching ? planRuleWrites(await readTransactions(db), edits, new Set(transactionIds)) : [];
  const updated = await writeUpdates(
    db,
    writes.map(({ id, classification }) => ({ id, classification: classification ?? FieldValue.delete() }))
  );
  logger.info('Rules edited', { names: edits.length, updated, callerUid });
  return { names: edits.length, updated };
}, JOB_OPTIONS);

/**
 * Admin-only: the selected transactions, categorized as if new. Those set manually are
 * skipped, or reset to the map's category when the admin chose to.
 */
export const categorizeSelected = adminCallable(async (data, callerUid): Promise<CategorizeResponse> => {
  const { transactionIds, resetManual } = parseCategorizeSelected(data);
  const ids = new Set(transactionIds);
  const response = await categorizeAndRecord(getFirestore(), 'manual', (all) => all.filter((tx) => ids.has(tx.id) && (resetManual || !isByUser(tx))));
  logger.info('Selected transactions categorized', { ...response, selected: ids.size, resetManual, callerUid });
  return response;
}, JOB_OPTIONS);

/**
 * When a scrape ends with at least one account scraped (its record in system_events turns
 * finished), categorizes what it brought. It fires on every write to the collection, its
 * own run records and the scrape's running record included, and ignores those
 * (endsScrapeWithData). Replaced categorizeAfterScrape, which ran on every new scrape
 * record: Firebase cannot move a deployed function from created to written events.
 */
export const categorizeOnScrapeEnd = onDocumentWritten({ document: `${SYSTEM_EVENTS_COLLECTION}/{eventId}`, ...JOB_OPTIONS }, async (event) => {
  const before = event.data?.before.data() as SystemEventDoc | undefined;
  const after = event.data?.after.data() as SystemEventDoc | undefined;
  if (!endsScrapeWithData(before, after)) {
    return;
  }
  const response = await categorizeAndRecord(getFirestore(), 'scrape', (all) => all.filter((tx) => !tx.classification));
  logger.info('New transactions categorized after a scrape', { ...response, eventId: event.params.eventId });
});
