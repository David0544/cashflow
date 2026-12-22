import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { parseSetCategory, parseSetManualOnly } from './logic.js';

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

describe('parseSetManualOnly', () => {
  it('accepts a transaction id, the flag and a history choice', () => {
    expect(parseSetManualOnly({ transactionId: 'a', manualOnly: true, history: 'fromNow' })).toEqual({
      transactionId: 'a',
      manualOnly: true,
      history: 'fromNow'
    });
  });

  it.each([
    ['a missing flag', { transactionId: 'a', history: 'all' }],
    ['an unknown history choice', { transactionId: 'a', manualOnly: false, history: 'past' }],
    ['an empty id', { transactionId: '', manualOnly: true, history: 'all' }]
  ])('rejects %s', (_, data) => {
    expect(() => parseSetManualOnly(data)).toThrow(RequestError);
  });
});
