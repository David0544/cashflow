import {
  FirestoreAccountDoc,
  FirestoreTransactionDoc,
  inferTransactionDirection,
  normalizeTransaction
} from '@finance-lab/shared';
import * as admin from 'firebase-admin';
import { ScrapedAccount } from './scraper.js';

if (!admin.apps.length) {
  admin.initializeApp();
}

const db = admin.firestore();
const BATCH_CHUNK_SIZE = 400;

interface PendingWrite {
  ref: admin.firestore.DocumentReference;
  data: Record<string, unknown>;
}

async function commitInChunks(writes: PendingWrite[]): Promise<void> {
  for (let i = 0; i < writes.length; i += BATCH_CHUNK_SIZE) {
    const batch = db.batch();
    for (const item of writes.slice(i, i + BATCH_CHUNK_SIZE)) {
      batch.set(item.ref, item.data, { merge: true });
    }
    await batch.commit();
  }
}

export async function persistScrapedAccounts(params: {
  configId: string;
  companyId: string;
  invertSign?: boolean;
  accounts: ScrapedAccount[];
}): Promise<{ accountsUpdated: number; transactionsUpserted: number }> {
  const nowIso = new Date().toISOString();
  const writes: PendingWrite[] = [];
  let transactionsUpserted = 0;

  for (const scrapedAcc of params.accounts) {
    const accountDocId = `${params.configId}_${scrapedAcc.accountNumber}`;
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
      ref: db.collection('accounts').doc(accountDocId),
      data: {
        ...accountDoc,
        lastUpdated: admin.firestore.FieldValue.serverTimestamp()
      }
    });

    for (const rawTx of scrapedAcc.txns ?? []) {
      const normalized = normalizeTransaction(accountDocId, params.companyId, rawTx);
      const direction = inferTransactionDirection(normalized, {
        invertSign: params.invertSign
      });

      // Omit `id` from document body since Firestore doc ID already holds it.
      const { id: _txId, ...txFields } = normalized;
      const txDoc: Omit<FirestoreTransactionDoc, 'id'> = {
        ...txFields,
        direction,
        updatedAtIso: nowIso
      };

      writes.push({
        ref: db.collection('transactions').doc(normalized.id),
        data: {
          ...txDoc,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        }
      });
      transactionsUpserted++;
    }
  }

  await commitInChunks(writes);

  return {
    accountsUpdated: params.accounts.length,
    transactionsUpserted
  };
}
