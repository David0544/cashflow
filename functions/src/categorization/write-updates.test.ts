import type { Firestore } from 'firebase-admin/firestore';
import { describe, expect, it } from 'vitest';
import { writeUpdates } from './write-updates.js';

/**
 * Like Firestore's BulkWriter: a write's promise settles only when its batch is sent, and
 * a batch is sent when full or on close(). `fail` maps doc ids to the error code their write gets.
 */
function fakeDb(batchSize: number, fail: Record<string, number> = {}) {
  const written: string[] = [];
  let queue: { id: string; resolve: () => void; reject: (error: unknown) => void }[] = [];
  const send = () => {
    for (const write of queue) {
      if (fail[write.id] !== undefined) {
        write.reject({ code: fail[write.id] });
      } else {
        written.push(write.id);
        write.resolve();
      }
    }
    queue = [];
  };
  const db = {
    collection: () => ({ doc: (id: string) => ({ id }) }),
    bulkWriter: () => ({
      onWriteError: () => undefined,
      update: (ref: { id: string }) =>
        new Promise<void>((resolve, reject) => {
          queue.push({ id: ref.id, resolve, reject });
          if (queue.length >= batchSize) {
            send();
          }
        }),
      close: async () => send()
    })
  };
  return { db: db as unknown as Firestore, written };
}

const update = (id: string) => ({ id, classification: { category: 'shopping' as const, subCategory: null, byUser: false } });

describe('writeUpdates', () => {
  it('finishes when the last batch is not full', async () => {
    const { db, written } = fakeDb(20);
    await expect(writeUpdates(db, ['a', 'b', 'c'].map(update))).resolves.toBe(3);
    expect(written).toEqual(['a', 'b', 'c']);
  });

  it('skips transactions deleted meanwhile', async () => {
    const { db } = fakeDb(20, { b: 5 });
    await expect(writeUpdates(db, ['a', 'b', 'c'].map(update))).resolves.toBe(2);
  });

  it('fails on any other write error', async () => {
    const { db } = fakeDb(20, { b: 7 });
    await expect(writeUpdates(db, ['a', 'b'].map(update))).rejects.toEqual({ code: 7 });
  });
});
