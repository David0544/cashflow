// Categorization (ADR-013): the post-scrape job and "Categorize selected", which categorize
// transactions from the name map (asking the classifier only about unknown names), and the
// admin-only dropdown that sets one transaction's category manually. names.ts decides;
// this module reads and writes.
import '../setup.js';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { RequestError } from '../admin-access.js';
import { adminCallable } from '../admin-callable.js';
import { SYSTEM_EVENTS_COLLECTION } from '../system/api.js';
import { NAME_MAP_COLLECTION, NAME_MAP_DOC, type CategorizeResponse, type NameMapDoc } from './api.js';
import { parseCategorizeSelected, parseSetCategory } from './logic.js';
import {
  currentClassification,
  isAskEachTime,
  isByUser,
  manualClassification,
  mergeAnswers,
  planAsNew,
  type NameMap,
  type NamedTransaction,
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
 * through the classifier, whose answers are saved for names still missing. Names it
 * fails on keep what they had, for the next run.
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

/** Admin-only: the row's dropdown sets that transaction's category manually; nothing else changes. */
export const setCategory = adminCallable(async (data, callerUid): Promise<void> => {
  const { transactionId, category } = parseSetCategory(data);
  try {
    await getFirestore().collection(TRANSACTIONS).doc(transactionId).update({ classification: manualClassification(category) });
  } catch (error) {
    if ((error as { code?: number }).code === NOT_FOUND) {
      throw new RequestError('not-found', 'The transaction no longer exists.');
    }
    throw error;
  }
  logger.info('Category set manually', { transactionId, category, callerUid });
});

// A first run asks about every name (hundreds): batches of 25, four at a time.
const JOB_OPTIONS = { timeoutSeconds: 540, memory: '512MiB' } as const;

/**
 * Admin-only: the selected transactions, categorized as if new. Those set manually are
 * skipped, or reset to the map's category when the admin chose to.
 */
export const categorizeSelected = adminCallable(async (data, callerUid): Promise<CategorizeResponse> => {
  const { transactionIds, resetManual } = parseCategorizeSelected(data);
  const ids = new Set(transactionIds);
  const response = await categorizeAsNew(getFirestore(), (all) => all.filter((tx) => ids.has(tx.id) && (resetManual || !isByUser(tx))));
  logger.info('Selected transactions categorized', { ...response, selected: ids.size, resetManual, callerUid });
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
