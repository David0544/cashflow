import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { parseCategorizeSelected, parseSetCategory, parseSetAskEachTime } from './logic.js';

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

describe('parseSetAskEachTime', () => {
  it('accepts a transaction id, the flag and a history choice', () => {
    expect(parseSetAskEachTime({ transactionId: 'a', askEachTime: true, history: 'fromNow' })).toEqual({
      transactionId: 'a',
      askEachTime: true,
      history: 'fromNow'
    });
  });

  it.each([
    ['a missing flag', { transactionId: 'a', history: 'all' }],
    ['an unknown history choice', { transactionId: 'a', askEachTime: false, history: 'past' }],
    ['an empty id', { transactionId: '', askEachTime: true, history: 'all' }]
  ])('rejects %s', (_, data) => {
    expect(() => parseSetAskEachTime(data)).toThrow(RequestError);
  });
});

describe('parseCategorizeSelected', () => {
  it('accepts ids and drops repeats', () => {
    expect(parseCategorizeSelected({ transactionIds: ['a', 'b', 'a'] })).toEqual({ transactionIds: ['a', 'b'] });
  });

  it.each([
    ['no ids', { transactionIds: [] }],
    ['not a list', { transactionIds: 'a' }],
    ['an invalid id', { transactionIds: ['a/b'] }]
  ])('rejects %s', (_, data) => {
    expect(() => parseCategorizeSelected(data)).toThrow(RequestError);
  });
});
