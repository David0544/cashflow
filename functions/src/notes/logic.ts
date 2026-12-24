// Pure rules for transaction notes: request parsing. No Firebase imports; tested in
// logic.test.ts.
import { RequestError } from '../admin-access.js';
import { MAX_NOTE, MAX_NOTE_TRANSACTIONS } from './api.js';

/**
 * A note as stored: line breaks kept (as \n), each line's spacing collapsed and trimmed,
 * blank lines at the start and end dropped. Empty means no note.
 */
export function tidyNote(note: string): string {
  return note
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\s+/g, ' '))
    .join('\n')
    .replace(/^\n+|\n+$/g, '');
}

/** Validates a setNote request; an empty note becomes null (clear it). */
export function parseSetNote(data: unknown): { transactionIds: string[]; note: string | null } {
  const { transactionIds, note } = (data ?? {}) as Record<string, unknown>;
  if (!Array.isArray(transactionIds) || transactionIds.length === 0 || transactionIds.length > MAX_NOTE_TRANSACTIONS) {
    throw new RequestError('invalid-argument', `Select 1 to ${MAX_NOTE_TRANSACTIONS} transactions.`);
  }
  // Firestore ids cannot contain '/', and one would address a different document.
  if (!transactionIds.every((id) => typeof id === 'string' && id !== '' && id.length <= 500 && !id.includes('/'))) {
    throw new RequestError('invalid-argument', 'A transaction id is not valid.');
  }
  if (typeof note !== 'string') {
    throw new RequestError('invalid-argument', 'The note must be text.');
  }
  const tidy = tidyNote(note);
  if (tidy.length > MAX_NOTE) {
    throw new RequestError('invalid-argument', `A note can be at most ${MAX_NOTE} characters.`);
  }
  return { transactionIds: [...new Set(transactionIds as string[])], note: tidy === '' ? null : tidy };
}
