import type { TransactionAiClassification } from '@finance-lab/shared';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import type { TransactionInput } from './schemas.js';

if (getApps().length === 0) {
  initializeApp();
}
const db = getFirestore();
// Firestore caps a batch at 500 operations.
const BATCH_CHUNK_SIZE = 400;

// Firestore cannot query for a missing field, so this reads every transaction and
// filters here. Fine for a personal history of a few thousand rows; past that,
// store an explicit "needs categorization" flag and query on it instead.
export async function loadUncategorized(): Promise<TransactionInput[]> {
  const snapshot = await db
    .collection('transactions')
    .select('date', 'description', 'memo', 'signedAmount', 'chargedCurrency', 'ai')
    .get();
  return snapshot.docs
    .filter((doc) => doc.get('ai') === undefined)
    .map((doc) => ({
      id: doc.id,
      date: String(doc.get('date') ?? ''),
      description: String(doc.get('description') ?? ''),
      memo: String(doc.get('memo') ?? ''),
      signedAmount: Number(doc.get('signedAmount') ?? 0),
      currency: String(doc.get('chargedCurrency') ?? 'ILS')
    }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

// Merge-writes only the `ai` field, so scraped fields are never touched here.
export async function saveClassifications(byId: Map<string, TransactionAiClassification>): Promise<void> {
  const entries = [...byId];
  for (let i = 0; i < entries.length; i += BATCH_CHUNK_SIZE) {
    const batch = db.batch();
    for (const [id, ai] of entries.slice(i, i + BATCH_CHUNK_SIZE)) {
      batch.set(db.collection('transactions').doc(id), { ai }, { merge: true });
    }
    await batch.commit();
  }
}
