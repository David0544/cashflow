import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScrapedAccount } from './scraper.js';

const fake = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock('firebase-admin/app', () => ({ getApps: () => [{}], initializeApp: vi.fn() }));
vi.mock('firebase-admin/firestore', async () => {
  const { FakeFirestore, SERVER_TIMESTAMP, DELETE_FIELD } = await import(
    './testing/fake-firestore.js'
  );
  fake.db = new FakeFirestore();
  return {
    getFirestore: () => fake.db,
    FieldValue: { serverTimestamp: () => SERVER_TIMESTAMP, delete: () => DELETE_FIELD },
    DocumentReference: class {}
  };
});

const { getLastSuccessAtIso, persistScrapedAccounts, recordScrapeSuccess } = await import(
  './firestore.js'
);
const { FakeFirestore } = await import('./testing/fake-firestore.js');
const db = fake.db as InstanceType<typeof FakeFirestore>;

const START = new Date('2026-12-01T00:00:00.000Z');

type RawTxn = ScrapedAccount['txns'][number];

function txn(overrides: Partial<RawTxn>): RawTxn {
  return {
    type: 'normal',
    date: '2026-12-10T00:00:00.000Z',
    processedDate: '2026-12-10T00:00:00.000Z',
    originalAmount: -100,
    originalCurrency: 'ILS',
    chargedAmount: -100,
    description: 'SHOP',
    status: 'completed',
    ...overrides
  } as RawTxn;
}

function account(txns: RawTxn[] | undefined, accountNumber = '1234'): ScrapedAccount {
  return { accountNumber, balance: 5000, txns } as ScrapedAccount;
}

function persist(accounts: ScrapedAccount[], invertSign = false) {
  return persistScrapedAccounts({
    configId: 'max_card',
    companyId: 'max',
    invertSign,
    startDate: START,
    accounts
  });
}

const transactions = () => db.docsOf('transactions');

beforeEach(() => db.reset());

describe('persistScrapedAccounts', () => {
  it('writes the account doc and normalized transaction docs', async () => {
    const summary = await persist([
      account([txn({ identifier: 'A1' }), txn({ identifier: 'A2', chargedAmount: 30 })])
    ]);

    expect(summary).toEqual({
      accountsUpdated: 1,
      transactionsUpserted: 2,
      transactionsSkipped: 0,
      stalePendingRemoved: 0
    });
    expect(db.read('accounts', 'max_card_1234')).toMatchObject({
      configId: 'max_card',
      companyId: 'max',
      balance: 5000,
      lastUpdated: '<server-timestamp>'
    });
    const docs = [...transactions().values()];
    expect(docs).toHaveLength(2);
    expect(docs[0]).toMatchObject({ accountId: 'max_card_1234', direction: 'debit', signedAmount: -100 });
    expect(docs[0]).not.toHaveProperty('id');
  });

  it('is idempotent and preserves AI fields across re-scrapes', async () => {
    const rows = [txn({ identifier: 'A1' })];
    await persist([account(rows)]);
    const [txId] = transactions().keys();
    db.write('transactions', txId, { ai: { category: 'groceries' } }, true);

    await persist([account(rows)]);

    expect(transactions().size).toBe(1);
    expect(db.read('transactions', txId)).toMatchObject({ ai: { category: 'groceries' } });
  });

  it('applies invertSign to the stored signed amount', async () => {
    await persist([account([txn({ identifier: 'A1', chargedAmount: 250 })])], true);

    const [doc] = transactions().values();
    expect(doc).toMatchObject({ chargedAmount: 250, direction: 'debit', signedAmount: -250 });
  });

  it('replaces "/" in account numbers for the document ID', async () => {
    await persist([account([], '874-123456/78')]);

    expect(db.read('accounts', 'max_card_874-123456_78')).toBeDefined();
  });

  it('splits large writes into multiple batches', async () => {
    const rows = Array.from({ length: 450 }, (_, i) => txn({ identifier: `T${i}` }));
    await persist([account(rows)]);

    expect(transactions().size).toBe(450);
    expect(db.batchCommits).toBe(2);
  });
});

describe('pending cleanup', () => {
  const pending = txn({ description: 'PENDING SHOP', status: 'pending' as RawTxn['status'] });
  const pendingId = async () => {
    await persist([account([pending])]);
    return [...transactions().keys()][0];
  };

  it('marks a missing pending doc first, then deletes it on the second miss', async () => {
    const id = await pendingId();

    const first = await persist([account([])]);
    expect(first.stalePendingRemoved).toBe(0);
    expect(db.read('transactions', id)).toMatchObject({ pendingMissedRuns: 1 });

    const second = await persist([account([])]);
    expect(second.stalePendingRemoved).toBe(1);
    expect(db.read('transactions', id)).toBeUndefined();
  });

  it('resets the miss counter when the pending transaction reappears', async () => {
    const id = await pendingId();
    await persist([account([])]);

    await persist([account([pending])]);
    expect(db.read('transactions', id)).not.toHaveProperty('pendingMissedRuns');

    await persist([account([])]);
    expect(db.read('transactions', id)).toMatchObject({ pendingMissedRuns: 1 });
  });

  it('ignores pending docs dated before the scraped range', async () => {
    await persist([account([{ ...pending, date: '2026-11-15T00:00:00.000Z' }])]);
    const [id] = transactions().keys();

    await persist([account([])]);
    await persist([account([])]);

    expect(db.read('transactions', id)).not.toHaveProperty('pendingMissedRuns');
  });

  it('skips cleanup when any row was invalid', async () => {
    const id = await pendingId();

    const summary = await persist([account([txn({ date: 'not-a-date' })])]);

    expect(summary.transactionsSkipped).toBe(1);
    expect(db.read('transactions', id)).not.toHaveProperty('pendingMissedRuns');
  });

  it('skips cleanup when the account came back without a transaction list', async () => {
    const id = await pendingId();

    await persist([account(undefined)]);

    expect(db.read('transactions', id)).not.toHaveProperty('pendingMissedRuns');
  });

  it('never touches completed docs or other accounts', async () => {
    await persist([account([txn({ identifier: 'C1' })])]);
    await persist([account([pending], '9999')]);
    const before = new Map(transactions());

    await persist([account([])]);
    await persist([account([])]);

    expect(transactions()).toEqual(before);
  });
});

describe('scrape state', () => {
  it('returns undefined before the first success and the stored start time after', async () => {
    expect(await getLastSuccessAtIso('max_card')).toBeUndefined();

    await recordScrapeSuccess({
      configId: 'max_card',
      startedAt: new Date('2026-12-16T06:00:00.000Z'),
      startDate: START
    });

    expect(await getLastSuccessAtIso('max_card')).toBe('2026-12-16T06:00:00.000Z');
    expect(db.read('scrape_state', 'max_card')).toMatchObject({
      configId: 'max_card',
      lastStartDateIso: START.toISOString()
    });
  });
});
