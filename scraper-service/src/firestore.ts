import {
  FirestoreAccountDoc,
  FirestoreCommandDoc,
  FirestoreScrapeStateDoc,
  FirestoreSystemEventDoc,
  FirestoreTransactionDoc,
  buildAccountDocId,
  normalizeTransactions
} from '@finance-lab/shared';
import { getApps, initializeApp } from 'firebase-admin/app';
import { DocumentReference, FieldValue, getFirestore } from 'firebase-admin/firestore';
import type { CommandUpdate } from './command-runner.js';
import { planPendingCleanup } from './pending-cleanup.js';
import { pendingCleanupFrom } from './scrape-window.js';
import type { ScrapedAccount } from './scraper.js';
import type { LatestRelease } from './system-events.js';

if (getApps().length === 0) {
  initializeApp();
}

const db = getFirestore();
// Firestore caps a batch at 500 operations.
const BATCH_CHUNK_SIZE = 400;

type PendingWrite =
  | { kind: 'set'; ref: DocumentReference; data: Record<string, unknown> }
  | { kind: 'delete'; ref: DocumentReference };

async function commitInChunks(writes: PendingWrite[]): Promise<void> {
  for (let i = 0; i < writes.length; i += BATCH_CHUNK_SIZE) {
    const batch = db.batch();
    for (const item of writes.slice(i, i + BATCH_CHUNK_SIZE)) {
      if (item.kind === 'set') {
        batch.set(item.ref, item.data, { merge: true });
      } else {
        batch.delete(item.ref);
      }
    }
    await batch.commit();
  }
}

// Pending transactions often lack a stable identifier and get a new ID once they
// complete, so pending docs that successful scrapes keep omitting are stale.
async function planStalePendingWrites(
  accountId: string,
  seenIds: ReadonlySet<string>,
  cleanupFromIso: string
): Promise<{ writes: PendingWrite[]; deleted: number }> {
  const snapshot = await db
    .collection('transactions')
    .where('accountId', '==', accountId)
    .where('status', '==', 'pending')
    .select('pendingMissedRuns', 'date')
    .get();
  const stored = snapshot.docs.map((doc) => ({
    id: doc.id,
    date: String(doc.get('date') ?? ''),
    missedRuns: Number(doc.get('pendingMissedRuns') ?? 0)
  }));
  const plan = planPendingCleanup(stored, seenIds, cleanupFromIso);
  const collection = db.collection('transactions');

  return {
    writes: [
      ...plan.deleteIds.map((id): PendingWrite => ({ kind: 'delete', ref: collection.doc(id) })),
      ...plan.markMissed.map(
        ({ id, missedRuns }): PendingWrite => ({
          kind: 'set',
          ref: collection.doc(id),
          data: { pendingMissedRuns: missedRuns }
        })
      )
    ],
    deleted: plan.deleteIds.length
  };
}

export interface PersistSummary {
  accountsUpdated: number;
  transactionsUpserted: number;
  transactionsSkipped: number;
  stalePendingRemoved: number;
}

export async function persistScrapedAccounts(params: {
  configId: string;
  companyId: string;
  invertSign?: boolean;
  startDate: Date;
  accounts: ScrapedAccount[];
}): Promise<PersistSummary> {
  const nowIso = new Date().toISOString();
  const cleanupFromIso = pendingCleanupFrom(params.startDate);
  const writes: PendingWrite[] = [];
  let transactionsUpserted = 0;
  let transactionsSkipped = 0;
  let stalePendingRemoved = 0;

  for (const scrapedAcc of params.accounts) {
    const accountDocId = buildAccountDocId(params.configId, scrapedAcc.accountNumber);
    const accountDoc: FirestoreAccountDoc = {
      id: accountDocId,
      configId: params.configId,
      companyId: params.companyId,
      accountNumber: scrapedAcc.accountNumber,
      balance: typeof scrapedAcc.balance === 'number' ? scrapedAcc.balance : null,
      currency: 'ILS',
      lastUpdatedIso: nowIso
    };

    writes.push({
      kind: 'set',
      ref: db.collection('accounts').doc(accountDocId),
      data: { ...accountDoc, lastUpdated: FieldValue.serverTimestamp() }
    });

    // Without a transaction list we can't tell which pending docs are stale.
    if (!scrapedAcc.txns) {
      continue;
    }

    const { transactions, skipped } = normalizeTransactions(
      accountDocId,
      params.companyId,
      scrapedAcc.txns,
      params.invertSign
    );
    for (const { reason } of skipped) {
      console.warn(`Skipping transaction for ${accountDocId}: ${reason}`);
    }
    transactionsSkipped += skipped.length;

    for (const normalized of transactions) {
      // Omit `id` from document body since Firestore doc ID already holds it.
      const { id: txId, ...txFields } = normalized;
      const txDoc: Omit<FirestoreTransactionDoc, 'id'> = { ...txFields, updatedAtIso: nowIso };

      writes.push({
        kind: 'set',
        ref: db.collection('transactions').doc(txId),
        data: {
          ...txDoc,
          updatedAt: FieldValue.serverTimestamp(),
          // Seen again, so any earlier misses no longer count as consecutive.
          pendingMissedRuns: FieldValue.delete()
        }
      });
      transactionsUpserted++;
    }

    // A skipped row may be a still-pending transaction, so its absence proves nothing.
    if (skipped.length > 0) {
      console.warn(`Skipping pending cleanup for ${accountDocId}: some rows were invalid`);
      continue;
    }
    const seenIds = new Set(transactions.map((tx) => tx.id));
    const cleanup = await planStalePendingWrites(accountDocId, seenIds, cleanupFromIso);
    writes.push(...cleanup.writes);
    stalePendingRemoved += cleanup.deleted;
  }

  await commitInChunks(writes);

  return {
    accountsUpdated: params.accounts.length,
    transactionsUpserted,
    transactionsSkipped,
    stalePendingRemoved
  };
}

const scrapeStateRef = (configId: string) => db.collection('scrape_state').doc(configId);

export async function getLastSuccessAtIso(configId: string): Promise<string | undefined> {
  const snapshot = await scrapeStateRef(configId).get();
  return snapshot.get('lastSuccessAtIso') as string | undefined;
}

// Pass the time the scrape started, not finished: anything posted while it ran may have
// been missed, and the next run's overlap starts from this point.
export async function recordScrapeSuccess(params: {
  configId: string;
  startedAt: Date;
  startDate: Date;
}): Promise<void> {
  const state: FirestoreScrapeStateDoc = {
    configId: params.configId,
    lastSuccessAtIso: params.startedAt.toISOString(),
    lastStartDateIso: params.startDate.toISOString()
  };
  await scrapeStateRef(params.configId).set(
    { ...state, updatedAt: FieldValue.serverTimestamp() },
    { merge: true }
  );
}

/**
 * Writes one entry of the Admin tab's history (`system_events`): under `id` when given,
 * replacing what is there (a running scrape's record), else as a new entry (auto ID).
 */
export async function recordSystemEvent(event: FirestoreSystemEventDoc, id?: string): Promise<void> {
  const events = db.collection('system_events');
  await (id ? events.doc(id).set(event) : events.add(event));
}

/**
 * The newest passed release in the history (recordBuild writes them), or undefined when
 * there is none. Uses the kind + ok + atIso index in firestore.indexes.json.
 */
export async function getLatestRelease(): Promise<LatestRelease | undefined> {
  const snapshot = await db
    .collection('system_events')
    .where('kind', '==', 'build')
    .where('ok', '==', true)
    .orderBy('atIso', 'desc')
    .limit(1)
    .get();
  const doc = snapshot.docs[0];
  return doc && { imageVersion: doc.get('imageVersion') ?? null, scraperFingerprint: doc.get('details.scraperFingerprint') ?? undefined };
}

/** A new auto ID for a `system_events` entry that is written more than once. */
export function newSystemEventId(): string {
  return db.collection('system_events').doc().id;
}

const commands = db.collection('commands');

/**
 * Calls `onPending` with the ids of all pending commands, oldest first, now and after
 * every change. The listener reconnects by itself after network drops; `onError` means it
 * stopped for good. Returns a function that stops listening.
 */
export function watchPendingCommands(onPending: (ids: string[]) => void, onError: (err: Error) => void): () => void {
  return commands.where('status', '==', 'pending').onSnapshot((snapshot) => {
    const docs = snapshot.docs.map((doc) => ({ id: doc.id, at: String(doc.get('requestedAtIso') ?? '') }));
    onPending(docs.sort((a, b) => a.at.localeCompare(b.at)).map((doc) => doc.id));
  }, onError);
}

/** Moves a pending command to running in a transaction; null when it is not pending any more. */
export async function claimCommand(id: string, now: Date): Promise<FirestoreCommandDoc | null> {
  const ref = commands.doc(id);
  return db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    const data = doc.data() as FirestoreCommandDoc | undefined;
    if (!data || data.status !== 'pending') {
      return null;
    }
    const claimed = { ...data, status: 'running' as const, startedAtIso: now.toISOString() };
    tx.update(ref, { status: claimed.status, startedAtIso: claimed.startedAtIso });
    return claimed;
  });
}

export async function updateCommand(id: string, fields: CommandUpdate): Promise<void> {
  await commands.doc(id).update(fields);
}

/**
 * Waits for the SMS code an admin types for a trust command (submitTrustCode stores it) and
 * clears it from the document at once, so it stays in Firestore for about a second. Null
 * when no code came within timeoutMs.
 */
export function waitForTrustCode(id: string, timeoutMs: number): Promise<string | null> {
  const ref = commands.doc(id);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (outcome: () => void): void => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        unsubscribe();
        outcome();
      }
    };
    const timer = setTimeout(() => finish(() => resolve(null)), timeoutMs);
    const unsubscribe = ref.onSnapshot((doc) => {
      const code = doc.get('code');
      if (typeof code === 'string' && code !== '') {
        finish(() => ref.update({ code: null }).then(() => resolve(code), reject));
      }
    }, (err) => finish(() => reject(err)));
  });
}

/**
 * Returns commands left running by a container that stopped mid-scrape (an image update,
 * a crash, a NAS reboot) to pending, so they run again. Only one scraper container
 * exists, so at startup nothing else can be running them. An interrupted trust fails
 * instead: running it again would send an SMS nobody is waiting for (ADR-017).
 */
export async function requeueInterruptedCommands(now: Date): Promise<number> {
  const snapshot = await commands.where('status', '==', 'running').get();
  await Promise.all(
    snapshot.docs.map((doc) =>
      doc.get('type') === 'trust'
        ? doc.ref.update({
            status: 'failed',
            finishedAtIso: now.toISOString(),
            step: null,
            code: null,
            error: 'The scraper restarted during the device trust; start it again'
          })
        : doc.ref.update({ status: 'pending', startedAtIso: null })
    )
  );
  return snapshot.size;
}
