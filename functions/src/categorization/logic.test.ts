import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { categorizeEvent, categorizeStartEvent, parseCategorizeSelected, parseEditRules, parseResetCategory, parseSetCategory } from './logic.js';

describe('parseSetCategory', () => {
  it('accepts selected ids and a known category, and drops repeats', () => {
    expect(parseSetCategory({ transactionIds: ['cal_1_abc', 'b', 'b'], category: 'groceries' })).toEqual({
      transactionIds: ['cal_1_abc', 'b'],
      category: 'groceries'
    });
  });

  it.each([
    ['no data', undefined],
    ['no ids', { transactionIds: [], category: 'groceries' }],
    ['an id with a slash', { transactionIds: ['a/b'], category: 'groceries' }],
    ['an unknown category', { transactionIds: ['a'], category: 'food' }],
    ['no category', { transactionIds: ['a'], category: null }]
  ])('rejects %s', (_, data) => {
    expect(() => parseSetCategory(data)).toThrow(RequestError);
  });
});

describe('parseEditRules', () => {
  const edit = { name: 'wolt', change: { category: 'groceries', subCategory: '  Delivery ' }, scope: 'history', overrideManual: false };

  it('accepts edits, trims the subcategory, and needs the ids only for a selected scope', () => {
    expect(parseEditRules({ edits: [edit] })).toEqual({
      edits: [{ name: 'wolt', change: { category: 'groceries', subCategory: 'Delivery' }, scope: 'history', overrideManual: false }],
      transactionIds: []
    });
    expect(parseEditRules({ edits: [{ ...edit, scope: 'selected' }], transactionIds: ['a', 'a'] }).transactionIds).toEqual(['a']);
    expect(parseEditRules({ edits: [{ ...edit, change: { remove: true } }, { ...edit, name: 'bit', change: { askEachTime: true } }] }).edits.map((e) => e.change)).toEqual([
      { remove: true },
      { askEachTime: true }
    ]);
  });

  it.each([
    ['no edits', { edits: [] }],
    ['a name not normalized', { edits: [{ ...edit, name: 'Wolt' }] }],
    ['a name twice', { edits: [edit, edit] }],
    ['an unknown category', { edits: [{ ...edit, change: { category: 'food' } }] }],
    ['an unknown scope', { edits: [{ ...edit, scope: 'all' }] }],
    ['a missing override choice', { edits: [{ ...edit, overrideManual: undefined }] }],
    ['a selected scope without ids', { edits: [{ ...edit, scope: 'selected' }] }],
    ['a long subcategory', { edits: [{ ...edit, change: { category: 'groceries', subCategory: 'x'.repeat(61) } }] }]
  ])('rejects %s', (_, data) => {
    expect(() => parseEditRules(data)).toThrow(RequestError);
  });
});

describe('parseResetCategory', () => {
  it('accepts selected ids and drops repeats', () => {
    expect(parseResetCategory({ transactionIds: ['a', 'b', 'a'] })).toEqual({ transactionIds: ['a', 'b'] });
  });

  it.each([
    ['no data', undefined],
    ['no ids', { transactionIds: [] }],
    ['an invalid id', { transactionIds: ['a/b'] }]
  ])('rejects %s', (_, data) => {
    expect(() => parseResetCategory(data)).toThrow(RequestError);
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

describe('categorizeEvent', () => {
  const run = {
    trigger: 'manual' as const,
    startedMs: Date.parse('2026-12-23T10:00:00.000Z'),
    finishedMs: Date.parse('2026-12-23T10:01:52.000Z'),
    considered: 40,
    response: { model: 'gemini', categorized: 38, fromMap: 25, fromAi: 15, needCategory: 4, newNames: 12, askEachTimeNames: 3, failedNames: 0 },
    errors: []
  };

  it('records a run where every name got an answer', () => {
    expect(categorizeEvent(run)).toEqual({
      kind: 'categorize',
      atIso: '2026-12-23T10:01:52.000Z',
      imageVersion: null,
      ok: true,
      details: {
        trigger: 'manual',
        considered: 40,
        model: 'gemini',
        categorized: 38,
        fromMap: 25,
        fromAi: 15,
        needCategory: 4,
        newNames: 12,
        askEachTimeNames: 3,
        failedNames: 0,
        error: null,
        durationMs: 112_000,
        running: false
      }
    });
  });

  it('records a run as running when it starts', () => {
    expect(categorizeStartEvent('scrape', run.startedMs)).toMatchObject({
      kind: 'categorize',
      atIso: '2026-12-23T10:00:00.000Z',
      ok: false,
      details: { trigger: 'scrape', considered: 0, running: true, error: null }
    });
  });

  it('fails a run with failed names, keeping the first error', () => {
    const event = categorizeEvent({ ...run, response: { ...run.response, failedNames: 25 }, errors: ['Timed out after 90s', 'quota exceeded'] });
    expect(event).toMatchObject({ ok: false, details: { failedNames: 25, error: 'Timed out after 90s' } });
  });

  it('records a run that failed as a whole', () => {
    const event = categorizeEvent({ ...run, trigger: 'scrape', response: undefined, failure: 'Firestore unavailable' });
    expect(event).toMatchObject({
      ok: false,
      details: { trigger: 'scrape', categorized: 0, model: null, failedNames: 0, error: 'Firestore unavailable' }
    });
  });
});
