import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { parseSetNote, tidyNote } from './logic.js';

describe('tidyNote', () => {
  it('keeps line breaks, tidies each line and drops blank edges', () => {
    expect(tidyNote('\n  Paid for   Dana \r\n\n she paid back in cash  \n\n')).toBe('Paid for Dana\n\nshe paid back in cash');
    expect(tidyNote('   ')).toBe('');
  });
});

describe('parseSetNote', () => {
  it('tidies the note and drops repeated ids', () => {
    expect(parseSetNote({ transactionIds: ['a', 'b', 'a'], note: '  Eilat trip ' })).toEqual({ transactionIds: ['a', 'b'], note: 'Eilat trip' });
  });

  it('turns an empty note into null, which clears it', () => {
    expect(parseSetNote({ transactionIds: ['a'], note: ' \n ' })).toEqual({ transactionIds: ['a'], note: null });
  });

  it.each([
    ['no ids', { transactionIds: [], note: 'x' }],
    ['a bad id', { transactionIds: ['a/b'], note: 'x' }],
    ['a missing note', { transactionIds: ['a'] }],
    ['a note too long', { transactionIds: ['a'], note: 'x'.repeat(501) }],
    ['nothing', undefined]
  ])('refuses %s', (_case, data) => {
    expect(() => parseSetNote(data)).toThrow(RequestError);
  });
});
