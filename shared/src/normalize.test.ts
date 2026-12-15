import { describe, expect, it } from 'vitest';
import {
  buildTransactionId,
  inferTransactionDirection,
  normalizeTransaction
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
      description: 'SHUFERSAL DEAL',
      memo: '',
      status: 'pending',
      type: 'normal'
    });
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

  it('falls back safely on invalid or whitespace-only date strings', () => {
    const normalized = normalizeTransaction('max_456', 'max', {
      date: '   not-a-date   ',
      processedDate: '   ',
      originalAmount: -50,
      chargedAmount: -50,
      description: 'TEST MERCHANT'
    });

    expect(normalized.date).toBe(new Date(0).toISOString());
    expect(normalized.processedDate).toBeNull();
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
