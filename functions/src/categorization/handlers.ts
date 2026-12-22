// Categorization (ADR-013): the post-scrape job that categorizes new transactions from
// the name map (asking the classifier only about unknown names), and the admin-only
// dropdown and "Ask each time" checkbox. names.ts decides; this module reads and writes.
import '../setup.js';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { adminCallable } from '../admin-callable.js';
import { SYSTEM_EVENTS_COLLECTION } from '../system/api.js';
import {
  NAME_MAP_COLLECTION,
  NAME_MAP_DOC,
  type CategorizeResponse,
  type NameMapDoc,
  type UpdateResponse
} from './api.js';
import { parseCategorizeSelected, parseSetCategory, parseSetAskEachTime } from './logic.js';
import {
  currentClassification,
  isAskEachTime,
  mergeAnswers,
  planAsNew,
  planSetCategory,
  planSetAskEachTime,
  type NameMap,
  type NamedTransaction,
  type NamePlan,
  type TransactionUpdate
} from './names.js';

const TRANSACTIONS = 'transactions';
const NOT_FOUND = 5;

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

/** Writes each transaction's classification; one deleted meanwhile (a stale pending row) is skipped. */
async function writeUpdates(db: Firestore, updates: readonly TransactionUpdate[]): Promise<number> {
  const writer = db.bulkWriter();
  writer.onWriteError((error) => error.code !== NOT_FOUND && error.failedAttempts < 3);
  const results = await Promise.allSettled(
    updates.map(({ id, classification }) => writer.update(db.collection(TRANSACTIONS).doc(id), { classification }))
  );
  await writer.close();
  const failures = results.flatMap((result) => (result.status === 'rejected' ? [result.reason as { code?: number }] : []));
  const real = failures.find((failure) => failure.code !== NOT_FOUND);
  if (real) {
    throw real;
  }
  return results.length - failures.length;
}

/**
 * Categorizes the picked transactions as if new: known names from the map, the rest
 * through the classifier, whose answers are saved for names still missing (an admin's
 * entry always wins). Names it fails on keep what they had, for the next run.
 */
async function categorizeAsNew(db: Firestore, pick: (all: StoredTransaction[]) => StoredTransaction[]): Promise<CategorizeResponse> {
  const pending = pick(await readTransactions(db));
  let names = namesOf((await nameMapRef(db).get()).data());
  let plan = planAsNew(pending, names);
  const response: CategorizeResponse = { model: null, categorized: 0, newNames: 0, askEachTimeNames: 0, failedNames: 0 };

  if (plan.unknown.size > 0) {
    // Loaded here: Genkit and the Vertex client would slow every other function's cold start.
    const { aiClassifier } = await import('./ai/genkit.js');
    const samples = [...plan.unknown].map(([name, tx]) => ({
      name,
      description: tx.description,
      memo: tx.memo,
      signedAmount: tx.signedAmount,
      currency: tx.currency
    }));
    const { answers, failed } = await aiClassifier.classify(samples);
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

  response.categorized = await writeUpdates(db, plan.updates);
  return response;
}

/**
 * Plans an admin's change against the current map inside a transaction (so two changes
 * to the map cannot overwrite each other), saves the name's entry, then the transactions.
 */
async function applyNamePlan(db: Firestore, makePlan: (names: NameMap, transactions: NamedTransaction[]) => NamePlan): Promise<UpdateResponse> {
  const transactions = await readTransactions(db);
  const plan = await db.runTransaction(async (transaction) => {
    const names = namesOf((await transaction.get(nameMapRef(db))).data());
    const planned = makePlan(names, transactions);
    if (planned.entry) {
      transaction.set(nameMapRef(db), { names: { ...names, [planned.name]: planned.entry } } satisfies NameMapDoc);
    }
    return planned;
  });
  return { updated: await writeUpdates(db, plan.updates) };
}

/** Admin-only: the row's category dropdown. */
export const setCategory = adminCallable(async (data, callerUid): Promise<UpdateResponse> => {
  const { transactionId, category } = parseSetCategory(data);
  const response = await applyNamePlan(getFirestore(), (names, transactions) => planSetCategory(names, transactions, transactionId, category));
  logger.info('Category set', { transactionId, category, ...response, callerUid });
  return response;
});

/** Admin-only: the row's "Ask each time" checkbox, with the admin's choice for past transactions. */
export const setAskEachTime = adminCallable(async (data, callerUid): Promise<UpdateResponse> => {
  const { transactionId, askEachTime, history } = parseSetAskEachTime(data);
  const response = await applyNamePlan(getFirestore(), (names, transactions) =>
    planSetAskEachTime(names, transactions, transactionId, askEachTime, history)
  );
  logger.info('Ask each time set', { transactionId, askEachTime, history, ...response, callerUid });
  return response;
});

// A first run asks about every name (hundreds): batches of 25, four at a time.
const JOB_OPTIONS = { timeoutSeconds: 540, memory: '512MiB' } as const;

/**
 * Admin-only: the selected transactions, categorized as if new. Realigns rows that no
 * longer match the map (e.g. after a "from now on" choice); replaces categories set by
 * hand on them, which the dashboard confirms first.
 */
export const categorizeSelected = adminCallable(async (data, callerUid): Promise<CategorizeResponse> => {
  const ids = new Set(parseCategorizeSelected(data).transactionIds);
  const response = await categorizeAsNew(getFirestore(), (all) => all.filter((tx) => ids.has(tx.id)));
  logger.info('Selected transactions categorized', { ...response, selected: ids.size, callerUid });
  return response;
}, JOB_OPTIONS);

/** After each scrape (the scraper's event in system_events), categorizes what it brought. */
export const categorizeAfterScrape = onDocumentCreated({ document: `${SYSTEM_EVENTS_COLLECTION}/{eventId}`, ...JOB_OPTIONS }, async (event) => {
  if (event.data?.get('kind') !== 'scrape') {
    return;
  }
  const response = await categorizeAsNew(getFirestore(), (all) => all.filter((tx) => !tx.classification));
  logger.info('New transactions categorized after a scrape', { ...response, eventId: event.params.eventId });
});
