import { describe, expect, it } from 'vitest';
import {
  InvalidTransactionError,
  buildAccountDocId,
  buildTransactionId,
  inferTransactionDirection,
  normalizeCurrency,
  normalizeTransaction,
  normalizeTransactions,
  toSignedAmount
} from './normalize.js';

describe('buildTransactionId', () => {
  it('returns the same ID across repeated runs for the same transaction', () => {
    const tx = {
      identifier: 'TX-9981',
      date: '2026-12-01T00:00:00.000Z',
      chargedAmount: -149.9,
      description: 'SUPER DEAL 042'
    };

    expect(buildTransactionId('leumi_123', tx)).toBe(buildTransactionId('leumi_123', tx));
  });

  it('falls back to a deterministic composite key when identifier is missing', () => {
    const first = buildTransactionId('max_456', {
      date: new Date('2026-12-02T10:00:00.000Z'),
      chargedAmount: -85,
      description: '  PANGO*1234   TLV  '
    });

    const second = buildTransactionId('max_456', {
      date: '2026-12-02T10:00:00.000Z',
      chargedAmount: -85,
      description: 'PANGO*1234 TLV'
    });

    expect(first).toBe(second);
    expect(first).toHaveLength(24);
  });

  it('produces distinct IDs for negative charges versus positive refunds/credits', () => {
    const debitId = buildTransactionId('max_456', {
      date: '2026-12-05T00:00:00.000Z',
      chargedAmount: -210,
      description: 'AMAZON EU'
    });
    const refundId = buildTransactionId('max_456', {
      date: '2026-12-05T00:00:00.000Z',
      chargedAmount: 210,
      description: 'AMAZON EU'
    });

    expect(debitId).not.toBe(refundId);
  });

  it('separates installments that reuse one identifier across months', () => {
    const installment = { identifier: 778899, chargedAmount: -300, description: 'IKEA' };
    const december = buildTransactionId('isracard_1', { ...installment, date: '2026-12-10' });
    const january = buildTransactionId('isracard_1', { ...installment, date: '2027-01-10' });

    expect(december).not.toBe(january);
  });

  it('keeps the ID when an identified transaction settles to a different amount', () => {
    const base = { identifier: 'ARN-1', date: '2026-12-10', description: 'AMAZON US' };

    expect(buildTransactionId('max_1', { ...base, chargedAmount: -152.3 })).toBe(
      buildTransactionId('max_1', { ...base, chargedAmount: -149.8 })
    );
  });

  it('keeps occurrence 0 equal to the default and makes later occurrences distinct', () => {
    const tx = { date: '2026-12-03', chargedAmount: -12, description: 'COFFEE' };

    expect(buildTransactionId('a', tx, 0)).toBe(buildTransactionId('a', tx));
    expect(buildTransactionId('a', tx, 1)).not.toBe(buildTransactionId('a', tx));
  });
});

describe('transaction currency', () => {
  it('keeps the billing currency separate from the purchase currency', () => {
    const normalized = normalizeTransaction('max_1', 'max', {
      date: '2026-12-10',
      originalAmount: -40,
      originalCurrency: 'USD',
      chargedAmount: -40,
      chargedCurrency: ' usd ',
      description: 'STEAM'
    });

    expect(normalized.chargedCurrency).toBe('USD');
    expect(normalized.signedAmount).toBe(-40);
  });

  it('turns symbols and local names into ISO codes', () => {
    const normalized = normalizeTransaction('cal_1', 'visaCal', {
      date: '2026-12-10',
      originalAmount: -40,
      originalCurrency: '$',
      chargedAmount: -150,
      chargedCurrency: ' ₪ ',
      description: 'AMAZON'
    });

    expect(normalized.originalCurrency).toBe('USD');
    expect(normalized.chargedCurrency).toBe('ILS');
    expect(['nis', 'ש"ח', '€', '£', ''].map((value) => normalizeCurrency(value))).toEqual(['ILS', 'ILS', 'EUR', 'GBP', 'ILS']);
  });
});

describe('buildAccountDocId', () => {
  it('replaces slashes, which Firestore forbids in document IDs', () => {
    expect(buildAccountDocId('leumi_main', '874-123456/78')).toBe('leumi_main_874-123456_78');
    expect(buildAccountDocId('disc', '1/2/3')).toBe('disc_1_2_3');
  });
});

describe('normalizeTransaction', () => {
  it('normalizes dates, currency defaults, whitespace, and pending status', () => {
    const normalized = normalizeTransaction('max_456', 'max', {
      date: '2026-12-10',
      originalAmount: -320,
      chargedAmount: -320,
      description: '  SHUFERSAL   DEAL  ',
      status: 'PENDING'
    });

    expect(normalized).toEqual({
      id: buildTransactionId('max_456', {
        date: '2026-12-10',
        chargedAmount: -320,
        description: 'SHUFERSAL DEAL'
      }),
      accountId: 'max_456',
      companyId: 'max',
      date: '2026-12-10T00:00:00.000Z',
      processedDate: null,
      originalAmount: -320,
      originalCurrency: 'ILS',
      chargedAmount: -320,
      chargedCurrency: 'ILS',
      description: 'SHUFERSAL DEAL',
      memo: '',
      status: 'pending',
      type: 'normal',
      direction: 'debit',
      signedAmount: -320
    });
  });

  it('derives direction and signed amount, honoring invertSign for flipped sources', () => {
    const purchase = {
      date: '2026-12-04',
      originalAmount: 300,
      chargedAmount: 300,
      description: 'ELECTRONICS STORE'
    };

    const inverted = normalizeTransaction('card_1', 'isracard', purchase, true);
    expect(inverted.direction).toBe('debit');
    expect(inverted.signedAmount).toBe(-300);
    expect(inverted.chargedAmount).toBe(300);

    const refund = normalizeTransaction('bank_1', 'leumi', {
      ...purchase,
      chargedAmount: -80,
      type: 'refund'
    });
    expect(refund.direction).toBe('credit');
    expect(refund.signedAmount).toBe(80);
  });

  it('handles foreign currency transactions with distinct original and charged amounts', () => {
    const normalized = normalizeTransaction('visa_789', 'visaCal', {
      date: '2026-12-11T12:00:00.000Z',
      originalAmount: -49.99,
      originalCurrency: ' usd ',
      chargedAmount: -185.4,
      description: '  OPENAI   API  ',
      memo: '  monthly   usage  ',
      status: 'completed'
    });

    expect(normalized.originalAmount).toBe(-49.99);
    expect(normalized.originalCurrency).toBe('USD');
    expect(normalized.chargedAmount).toBe(-185.4);
    expect(normalized.chargedCurrency).toBe('ILS');
    expect(normalized.description).toBe('OPENAI API');
    expect(normalized.memo).toBe('monthly usage');
  });

  it('handles positive credits/income without altering sign conventions', () => {
    const normalized = normalizeTransaction('leumi_123', 'leumi', {
      date: '2026-12-01T08:00:00.000Z',
      originalAmount: 12500,
      chargedAmount: 12500,
      description: '  REFUND / CREDIT  ',
      type: 'refund'
    });

    expect(normalized.chargedAmount).toBe(12500);
    expect(normalized.type).toBe('refund');
  });

  it('treats a whitespace-only processed date as missing', () => {
    const normalized = normalizeTransaction('max_456', 'max', {
      date: '2026-12-01',
      processedDate: '   ',
      originalAmount: -50,
      chargedAmount: -50,
      description: 'TEST MERCHANT'
    });

    expect(normalized.processedDate).toBeNull();
  });

  it('throws on an invalid transaction date instead of inventing one', () => {
    expect(() =>
      normalizeTransaction('max_456', 'max', {
        date: '   not-a-date   ',
        originalAmount: -50,
        chargedAmount: -50,
        description: 'TEST MERCHANT'
      })
    ).toThrow(InvalidTransactionError);
  });
});

describe('normalizeTransactions', () => {
  const coffee = {
    date: '2026-12-03',
    originalAmount: -12,
    chargedAmount: -12,
    description: 'COFFEE'
  };

  it('gives identical transactions in one batch distinct, stable IDs', () => {
    const first = normalizeTransactions('acc', 'max', [coffee, coffee]);
    const second = normalizeTransactions('acc', 'max', [coffee, coffee]);
    const ids = first.transactions.map((tx) => tx.id);

    expect(new Set(ids).size).toBe(2);
    expect(ids[0]).toBe(buildTransactionId('acc', coffee));
    expect(second.transactions.map((tx) => tx.id)).toEqual(ids);
  });

  it('cannot be fooled by a description that looks like an occurrence suffix', () => {
    const { transactions } = normalizeTransactions('acc', 'max', [
      { ...coffee, description: 'PAYBOX' },
      { ...coffee, description: 'PAYBOX' },
      { ...coffee, description: 'PAYBOX#1' }
    ]);

    expect(new Set(transactions.map((tx) => tx.id)).size).toBe(3);
  });

  it('keeps a completed transaction\'s ID when a same-key pending sibling disappears', () => {
    const completed = { ...coffee, description: 'RAV KAV', status: 'completed' };
    const pending = { ...coffee, description: 'RAV KAV', status: 'pending' };

    const before = normalizeTransactions('acc', 'max', [pending, completed]).transactions;
    const after = normalizeTransactions('acc', 'max', [completed]).transactions;

    const completedBefore = before.find((tx) => tx.status === 'completed');
    expect(after[0].id).toBe(completedBefore?.id);
  });

  it('assigns the same ID to each transaction regardless of source row order', () => {
    const rent = { identifier: 'REF-7', date: '2026-12-01', originalAmount: -500, chargedAmount: -500, description: 'RENT' };
    const gym = { ...rent, description: 'GYM' };

    const idsByDescription = (rows: (typeof rent)[]) =>
      Object.fromEntries(
        normalizeTransactions('acc', 'hapoalim', rows).transactions.map((tx) => [tx.description, tx.id])
      );

    expect(idsByDescription([rent, gym])).toEqual(idsByDescription([gym, rent]));
  });

  it('applies invertSign to every transaction in the batch', () => {
    const { transactions } = normalizeTransactions(
      'acc',
      'max',
      [{ ...coffee, chargedAmount: 12 }],
      true
    );

    expect(transactions[0].signedAmount).toBe(-12);
  });

  it('skips transactions with invalid dates and reports why', () => {
    const result = normalizeTransactions('acc', 'max', [coffee, { ...coffee, date: 'garbage' }]);

    expect(result.transactions).toHaveLength(1);
    expect(result.skipped).toHaveLength(1);
    expect(result.skipped[0].reason).toContain('Invalid transaction date');
  });
});

describe('inferTransactionDirection', () => {
  it('classifies negative charges as debit, positive credits as credit, and zero as neutral', () => {
    expect(inferTransactionDirection({ chargedAmount: -120, type: 'normal' })).toBe('debit');
    expect(inferTransactionDirection({ chargedAmount: 250, type: 'normal' })).toBe('credit');
    expect(inferTransactionDirection({ chargedAmount: 0, type: 'normal' })).toBe('neutral');
  });

  it('honors explicit credit/refund types and optional sign inversion', () => {
    expect(inferTransactionDirection({ chargedAmount: -80, type: 'refund' })).toBe('credit');
    expect(
      inferTransactionDirection({ chargedAmount: 80, type: 'normal' }, { invertSign: true })
    ).toBe('debit');
  });
});

describe('toSignedAmount', () => {
  it('makes money out negative and money in positive regardless of source sign', () => {
    expect(toSignedAmount(80, 'debit')).toBe(-80);
    expect(toSignedAmount(-80, 'debit')).toBe(-80);
    expect(toSignedAmount(-80, 'credit')).toBe(80);
    expect(toSignedAmount(0, 'neutral')).toBe(0);
  });
});
