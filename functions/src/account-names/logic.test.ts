import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { parseRenameAccount } from './logic.js';

describe('parseRenameAccount', () => {
  it('trims and collapses the name', () => {
    expect(parseRenameAccount({ accountId: 'cal_6119', displayName: '  Family   groceries ' })).toEqual({
      accountId: 'cal_6119',
      displayName: 'Family groceries'
    });
  });

  it('turns an empty name into null, which clears it', () => {
    expect(parseRenameAccount({ accountId: 'cal_6119', displayName: '   ' })).toEqual({ accountId: 'cal_6119', displayName: null });
  });

  it('rejects a bad account id, a missing name and a name too long', () => {
    expect(() => parseRenameAccount({ accountId: 'a/b', displayName: 'x' })).toThrow(RequestError);
    expect(() => parseRenameAccount({ accountId: '', displayName: 'x' })).toThrow(RequestError);
    expect(() => parseRenameAccount({ accountId: 'cal_1' })).toThrow(RequestError);
    expect(() => parseRenameAccount({ accountId: 'cal_1', displayName: 'x'.repeat(41) })).toThrow(RequestError);
    expect(() => parseRenameAccount(undefined)).toThrow(RequestError);
  });
});
