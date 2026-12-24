// Contract of the admin-only function that writes a free-text note on transactions,
// shared with the dashboard (dashboard/src/transactions imports it). Kept free of imports
// so either side can compile it.

/** Longest note accepted (line breaks count). */
export const MAX_NOTE = 500;

/** Most transactions one call takes: one note can label a whole trip or project. */
export const MAX_NOTE_TRANSACTIONS = 1000;

export interface SetNoteRequest {
  transactionIds: string[];
  /** The note for each of them; empty clears it. */
  note: string;
}

export interface SetNoteResponse {
  /** Transactions written; ones deleted meanwhile (stale pending rows) are skipped. */
  updated: number;
}

export const NOTE_FUNCTIONS = {
  setNote: 'setNote'
} as const;
