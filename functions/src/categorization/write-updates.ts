// Writes categorization results. Takes the Firestore instance as a parameter (types only),
// so write-updates.test.ts can run it against a fake BulkWriter.
import type { FieldValue, Firestore } from 'firebase-admin/firestore';
import type { Classification } from './api.js';

/** A transaction's new classification; FieldValue.delete() removes it (not categorized). */
export interface ClassificationWrite {
  id: string;
  classification: Classification | FieldValue;
}

const TRANSACTIONS = 'transactions';
const NOT_FOUND = 5;

/**
 * Writes each transaction's classification; one deleted meanwhile (a stale pending row) is
 * skipped. Returns how many were written. A BulkWriter sends writes only in full batches or
 * when flushed, so it is closed before its write promises are awaited: awaiting them first
 * waits forever whenever the last batch is not full.
 */
export async function writeUpdates(db: Firestore, updates: readonly ClassificationWrite[]): Promise<number> {
  const writer = db.bulkWriter();
  writer.onWriteError((error) => error.code !== NOT_FOUND && error.failedAttempts < 3);
  const writes = updates.map(({ id, classification }) => writer.update(db.collection(TRANSACTIONS).doc(id), { classification }));
  await writer.close();
  const results = await Promise.allSettled(writes);
  const failures = results.flatMap((result) => (result.status === 'rejected' ? [result.reason as { code?: number }] : []));
  const real = failures.find((failure) => failure.code !== NOT_FOUND);
  if (real) {
    throw real;
  }
  return results.length - failures.length;
}
