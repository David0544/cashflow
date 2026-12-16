// A pending doc is deleted only after this many consecutive successful scrapes omit it.
// One miss is not enough: sources sometimes return an empty pending list on a
// successful run (e.g. Visa Cal when its pending endpoint has no result).
export const PENDING_MISSES_BEFORE_DELETE = 2;

export interface StoredPendingTx {
  id: string;
  date: string;
  missedRuns: number;
}

export interface PendingCleanupPlan {
  deleteIds: string[];
  markMissed: { id: string; missedRuns: number }[];
}

// Only docs dated on or after `cleanupFromIso` are judged: older ones are outside the
// scraped range, so their absence says nothing. ISO UTC strings compare chronologically.
export function planPendingCleanup(
  stored: StoredPendingTx[],
  seenIds: ReadonlySet<string>,
  cleanupFromIso: string
): PendingCleanupPlan {
  const plan: PendingCleanupPlan = { deleteIds: [], markMissed: [] };
  for (const { id, date, missedRuns } of stored) {
    if (seenIds.has(id) || date < cleanupFromIso) {
      continue;
    }
    const nextMissed = missedRuns + 1;
    if (nextMissed >= PENDING_MISSES_BEFORE_DELETE) {
      plan.deleteIds.push(id);
    } else {
      plan.markMissed.push({ id, missedRuns: nextMissed });
    }
  }
  return plan;
}
