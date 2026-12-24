import { describe, expect, it, vi } from 'vitest';
import type { NameSample } from '../classifier.js';
import type { CategoryDef } from '../api.js';
import { answerFrom, createAiClassifier } from './classifier.js';
import type { NameInput } from './schemas.js';

vi.mock('firebase-functions/logger', () => ({ info: vi.fn(), warn: vi.fn() }));

const sample = (name: string): NameSample => ({ name, description: name.toUpperCase(), memo: '', signedAmount: -10, currency: 'ILS' });

const categories: CategoryDef[] = [{ id: 'health', label: 'Health', description: 'd', subCategories: [{ id: 'Pharmacy', label: 'Pharmacy' }] }];

describe('answerFrom', () => {
  it('maps askEachTime, or a missing category, to askEachTime', () => {
    expect(answerFrom({ id: '1', askEachTime: true, category: 'shopping', subCategory: 'x' }, categories)).toEqual({ askEachTime: true });
    expect(answerFrom({ id: '1', askEachTime: false, category: null, subCategory: null }, categories)).toEqual({ askEachTime: true });
  });

  it('keeps only a listed sub-category, matched loosely', () => {
    expect(answerFrom({ id: '1', askEachTime: false, category: 'health', subCategory: ' pharmacy ' }, categories)).toEqual({ category: 'health', subCategory: 'Pharmacy' });
    expect(answerFrom({ id: '1', askEachTime: false, category: 'health', subCategory: 'Dentist' }, categories)).toEqual({ category: 'health', subCategory: null });
    expect(answerFrom({ id: '1', askEachTime: false, category: 'health', subCategory: ' ' }, categories)).toEqual({ category: 'health', subCategory: null });
  });

  it('gives no answer for a category the list lacks (ADR-019)', () => {
    expect(answerFrom({ id: '1', askEachTime: false, category: 'pets', subCategory: null }, categories)).toBeUndefined();
  });
});

describe('createAiClassifier', () => {
  it('sends short ids without the names and maps answers back; unanswered names fail', async () => {
    const sent: NameInput[] = [];
    const lists: unknown[] = [];
    const classifier = createAiClassifier('fake', async ({ names, categories: listed }) => {
      sent.push(...names);
      lists.push(listed);
      return { answers: [{ id: '2', askEachTime: true, category: null, subCategory: null }], missingIds: ['1'], unexpectedIds: [] };
    });

    const result = await classifier.classify([sample('wolt'), sample('paypal')], categories);

    expect(sent).toEqual([
      { id: '1', description: 'WOLT', memo: '', signedAmount: -10, currency: 'ILS' },
      { id: '2', description: 'PAYPAL', memo: '', signedAmount: -10, currency: 'ILS' }
    ]);
    expect([...result.answers]).toEqual([['paypal', { askEachTime: true }]]);
    expect(result.failed).toEqual(['wolt']);
    expect(result.errors).toEqual([]);
    expect(classifier.model).toBe('fake');
    expect(lists).toEqual([[{ id: 'health', description: 'd', subCategories: ['Pharmacy'] }]]);
  });

  it('counts a name answered with an unlisted category as failed, to ask again next run', async () => {
    const classifier = createAiClassifier('fake', async () => ({
      answers: [{ id: '1', askEachTime: false, category: 'pets', subCategory: null }],
      missingIds: [],
      unexpectedIds: []
    }));
    const result = await classifier.classify([sample('vet')], categories);
    expect(result.answers.size).toBe(0);
    expect(result.failed).toEqual(['vet']);
  });

  it('never offers or accepts a category left out of totals (ADR-020)', async () => {
    const withTransfers: CategoryDef[] = [...categories, { id: 'own_transfers', label: 'Own transfers', description: 'd', subCategories: [], excludeFromTotals: true }];
    const lists: unknown[] = [];
    const classifier = createAiClassifier('fake', async ({ categories: listed }) => {
      lists.push(listed);
      return { answers: [{ id: '1', askEachTime: false, category: 'own_transfers', subCategory: null }], missingIds: [], unexpectedIds: [] };
    });
    const result = await classifier.classify([sample('bank')], withTransfers);
    expect(lists).toEqual([[{ id: 'health', description: 'd', subCategories: ['Pharmacy'] }]]);
    expect(result.failed).toEqual(['bank']);
  });
});
