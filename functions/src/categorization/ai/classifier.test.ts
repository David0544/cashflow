import { describe, expect, it, vi } from 'vitest';
import type { NameSample } from '../classifier.js';
import { answerFrom, createAiClassifier } from './classifier.js';
import type { NameInput } from './schemas.js';

vi.mock('firebase-functions/logger', () => ({ info: vi.fn(), warn: vi.fn() }));

const sample = (name: string): NameSample => ({ name, description: name.toUpperCase(), memo: '', signedAmount: -10, currency: 'ILS' });

describe('answerFrom', () => {
  it('maps askEachTime, or a missing category, to askEachTime; trims the subcategory', () => {
    expect(answerFrom({ id: '1', askEachTime: true, category: 'shopping', subCategory: 'x' })).toEqual({ askEachTime: true });
    expect(answerFrom({ id: '1', askEachTime: false, category: null, subCategory: null })).toEqual({ askEachTime: true });
    expect(answerFrom({ id: '1', askEachTime: false, category: 'health', subCategory: ' Pharmacy ' })).toEqual({ category: 'health', subCategory: 'Pharmacy' });
    expect(answerFrom({ id: '1', askEachTime: false, category: 'health', subCategory: ' ' })).toEqual({ category: 'health', subCategory: null });
  });
});

describe('createAiClassifier', () => {
  it('sends short ids without the names and maps answers back; unanswered names fail', async () => {
    const sent: NameInput[] = [];
    const classifier = createAiClassifier('fake', async ({ names }) => {
      sent.push(...names);
      return { answers: [{ id: '2', askEachTime: true, category: null, subCategory: null }], missingIds: ['1'], unexpectedIds: [] };
    });

    const result = await classifier.classify([sample('wolt'), sample('paypal')]);

    expect(sent).toEqual([
      { id: '1', description: 'WOLT', memo: '', signedAmount: -10, currency: 'ILS' },
      { id: '2', description: 'PAYPAL', memo: '', signedAmount: -10, currency: 'ILS' }
    ]);
    expect([...result.answers]).toEqual([['paypal', { askEachTime: true }]]);
    expect(result.failed).toEqual(['wolt']);
    expect(result.errors).toEqual([]);
    expect(classifier.model).toBe('fake');
  });
});
