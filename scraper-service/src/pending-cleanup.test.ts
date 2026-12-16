import { describe, expect, it } from 'vitest';
import { planPendingCleanup } from './pending-cleanup.js';

const FROM = '2026-12-01T00:00:00.000Z';
const IN_RANGE = '2026-12-10T00:00:00.000Z';

describe('planPendingCleanup', () => {
  it('leaves pending docs that the scrape returned untouched', () => {
    const plan = planPendingCleanup(
      [{ id: 'a', date: IN_RANGE, missedRuns: 1 }],
      new Set(['a']),
      FROM
    );

    expect(plan).toEqual({ deleteIds: [], markMissed: [] });
  });

  it('marks a first miss instead of deleting', () => {
    const plan = planPendingCleanup([{ id: 'a', date: IN_RANGE, missedRuns: 0 }], new Set(), FROM);

    expect(plan).toEqual({ deleteIds: [], markMissed: [{ id: 'a', missedRuns: 1 }] });
  });

  it('deletes on the second consecutive miss', () => {
    const plan = planPendingCleanup(
      [
        { id: 'stale', date: IN_RANGE, missedRuns: 1 },
        { id: 'fresh', date: IN_RANGE, missedRuns: 0 },
        { id: 'seen', date: IN_RANGE, missedRuns: 1 }
      ],
      new Set(['seen']),
      FROM
    );

    expect(plan.deleteIds).toEqual(['stale']);
    expect(plan.markMissed).toEqual([{ id: 'fresh', missedRuns: 1 }]);
  });

  it('ignores pending docs dated before the scraped range', () => {
    const plan = planPendingCleanup(
      [{ id: 'old', date: '2026-11-20T00:00:00.000Z', missedRuns: 1 }],
      new Set(),
      FROM
    );

    expect(plan).toEqual({ deleteIds: [], markMissed: [] });
  });
});
