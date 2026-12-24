// Admin-only notes on transactions. The scraper writes transaction documents with merges
// and never sets `note`, so a note survives every scrape.
import '../setup.js';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { adminCallable } from '../admin-callable.js';
import { writeTransactionFields } from '../categorization/write-updates.js';
import type { SetNoteResponse } from './api.js';
import { parseSetNote } from './logic.js';

/** Sets or clears the note of the selected transactions; ones deleted meanwhile are skipped. */
export const setNote = adminCallable(async (data, callerUid): Promise<SetNoteResponse> => {
  const { transactionIds, note } = parseSetNote(data);
  const updated = await writeTransactionFields(
    getFirestore(),
    transactionIds.map((id) => ({ id, fields: { note: note ?? FieldValue.delete() } }))
  );
  logger.info('Transaction notes set', { selected: transactionIds.length, updated, cleared: note === null, callerUid });
  return { updated };
});
