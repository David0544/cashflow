import { describe, expect, it } from 'vitest';
import type { HomeTransaction } from '../home/home-view.js';
import { describePartialSave, describeSaved, formChanges, initialForm, showsOriginal, sourceLabel, typeLabel } from './transaction-edit.js';

const tx = (overrides: Partial<HomeTransaction> = {}): HomeTransaction =>
  ({ id: 't', description: 'Bit', memo: '', classification: { category: 'restaurants', subCategory: 'Cafe', byUser: false }, ...overrides }) as HomeTransaction;

describe('details', () => {
  it('names where the category came from', () => {
    expect(sourceLabel({ category: 'health', subCategory: null, byUser: true })).toBe('Manual');
    expect(sourceLabel({ category: 'health', subCategory: null, byUser: false, byRule: true })).toBe('Rule');
    expect(sourceLabel({ category: 'health', subCategory: null, byUser: false })).toBe('AI');
    expect(sourceLabel(undefined)).toBeUndefined();
  });

  it('shows the original amount only when it differs from the charge', () => {
    const money = (originalAmount: number, originalCurrency: string) => tx({ originalAmount, originalCurrency, chargedAmount: -100, chargedCurrency: 'ILS' });
    expect(showsOriginal(money(-100, 'ILS'))).toBe(false);
    expect(showsOriginal(money(-27, 'USD'))).toBe(true);
    expect(showsOriginal(money(-300, 'ILS'))).toBe(true);
  });

  it('shows the charge type only when it is not a regular charge', () => {
    expect(typeLabel('normal')).toBeUndefined();
    expect(typeLabel('')).toBeUndefined();
    expect(typeLabel('installments')).toBe('Installments');
    expect(typeLabel('other')).toBe('other');
  });
});

describe('initialForm', () => {
  it('starts from the note and category the transaction has, or empty', () => {
    expect(initialForm(tx({ note: 'Dana' }))).toEqual({ note: 'Dana', category: 'restaurants', subCategory: 'Cafe' });
    expect(initialForm(tx({ classification: undefined }))).toEqual({ note: '', category: '', subCategory: '' });
    expect(initialForm(tx({ classification: { category: null, subCategory: null, byUser: false } }))).toEqual({ note: '', category: '', subCategory: '' });
  });
});

describe('formChanges', () => {
  it('sends nothing when nothing changed, spacing aside', () => {
    expect(formChanges(tx({ note: 'Dana' }), { note: ' Dana ', category: 'restaurants', subCategory: 'Cafe' })).toEqual({});
  });

  it('sends a changed or cleared note', () => {
    expect(formChanges(tx(), { ...initialForm(tx()), note: 'Paid for Dana' })).toEqual({ note: 'Paid for Dana' });
    expect(formChanges(tx({ note: 'x' }), { ...initialForm(tx()), note: '' })).toEqual({ note: '' });
  });

  it('sends a changed category or sub-category, none as null', () => {
    expect(formChanges(tx(), { note: '', category: 'restaurants', subCategory: '' })).toEqual({ category: { category: 'restaurants', subCategory: null } });
    expect(formChanges(tx({ classification: undefined }), { note: '', category: 'health', subCategory: 'Pharmacy' })).toEqual({
      category: { category: 'health', subCategory: 'Pharmacy' }
    });
  });
});

describe('result lines', () => {
  it('lists what was saved', () => {
    expect(describeSaved(['note', 'category'])).toBe('Saved: note, category.');
    expect(describeSaved([])).toBe('Nothing to save.');
  });

  it('says what was saved before a part failed', () => {
    expect(describePartialSave(['rule (2 transactions)'], 'note', 'Try again.')).toBe('Saved rule (2 transactions), but saving the note failed: Try again.');
    expect(describePartialSave([], 'rule', 'Try again.')).toBe('Saving the rule failed: Try again.');
  });
});
