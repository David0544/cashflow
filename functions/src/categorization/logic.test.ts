import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { parseCategorizeSelected, parseSetCategory } from './logic.js';

describe('parseSetCategory', () => {
  it('accepts a transaction id and a known category', () => {
    expect(parseSetCategory({ transactionId: 'cal_1_abc', category: 'groceries' })).toEqual({ transactionId: 'cal_1_abc', category: 'groceries' });
  });

  it.each([
    ['no data', undefined],
    ['an id with a slash', { transactionId: 'a/b', category: 'groceries' }],
    ['an unknown category', { transactionId: 'a', category: 'food' }],
    ['no category', { transactionId: 'a', category: null }]
  ])('rejects %s', (_, data) => {
    expect(() => parseSetCategory(data)).toThrow(RequestError);
  });
});

describe('parseCategorizeSelected', () => {
  it('accepts ids and the reset choice, and drops repeats', () => {
    expect(parseCategorizeSelected({ transactionIds: ['a', 'b', 'a'], resetManual: true })).toEqual({ transactionIds: ['a', 'b'], resetManual: true });
  });

  it.each([
    ['no ids', { transactionIds: [], resetManual: false }],
    ['not a list', { transactionIds: 'a', resetManual: false }],
    ['an invalid id', { transactionIds: ['a/b'], resetManual: false }],
    ['a missing reset choice', { transactionIds: ['a'] }]
  ])('rejects %s', (_, data) => {
    expect(() => parseCategorizeSelected(data)).toThrow(RequestError);
  });
});
