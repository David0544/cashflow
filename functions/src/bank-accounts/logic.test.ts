import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import {
  addAccount,
  maskValue,
  parseAddRequest,
  loginOf,
  parseAccountIdRequest,
  parseStoredAccounts,
  parseUpdateLoginRequest,
  removeAccount,
  serializeAccounts,
  toBankAccountSummary,
  updateLogin,
  type StoredAccount
} from './logic.js';

const isracard: StoredAccount = {
  id: 'isracard_main',
  companyId: 'isracard',
  invertSign: true,
  credentials: { id: '123456789', card6Digits: '654321', password: 'secret-1' }
};
const max: StoredAccount = {
  id: 'max_family',
  companyId: 'max',
  credentials: { username: 'family', password: 'secret-2' }
};

function expectRequestError(run: () => unknown, code: RequestError['code']) {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(RequestError);
    expect((error as RequestError).code).toBe(code);
    return error as RequestError;
  }
  throw new Error('expected a RequestError');
}

describe('parseStoredAccounts', () => {
  it('round-trips with serializeAccounts, keeping extra fields', () => {
    expect(parseStoredAccounts(serializeAccounts([isracard, max]))).toEqual([isracard, max]);
  });

  it('rejects invalid JSON without echoing it', () => {
    expect(() => parseStoredAccounts('{"password":"hunter2"')).toThrow(/^BANK_CREDENTIALS is not valid JSON$/);
  });

  it('rejects entries missing required fields', () => {
    expect(() => parseStoredAccounts('{"accounts":[{"id":"x"}]}')).toThrow(/accounts\[0\]/);
    expect(() => parseStoredAccounts('{}')).toThrow(/accounts array/);
  });
});

describe('maskValue / toBankAccountSummary', () => {
  it('shows only the last 3 characters', () => {
    expect(maskValue('123456789')).toBe('••••789');
    expect(maskValue('abcd')).toBe('••••');
  });

  it('masks the first non-secret field and never includes the password', () => {
    const summary = toBankAccountSummary(isracard);
    expect(summary).toEqual({
      id: 'isracard_main',
      companyId: 'isracard',
      companyName: 'Isracard',
      maskedLogin: '••••789'
    });
    expect(JSON.stringify(summary)).not.toContain('secret-1');
  });

  it('falls back to the company id for a company not offered here', () => {
    const summary = toBankAccountSummary({ id: 'oz', companyId: 'oneZero', credentials: { email: 'a@b.c' } });
    expect(summary.companyName).toBe('oneZero');
    expect(summary.maskedLogin).toBe('••••');
  });
});

describe('parseAddRequest', () => {
  const valid = { id: 'max_2', companyId: 'max', credentials: { username: ' me ', password: ' pa ss ' } };

  it('trims the name and non-secret fields but keeps the password as typed', () => {
    expect(parseAddRequest({ ...valid, id: ' max_2 ' })).toEqual({
      id: 'max_2',
      companyId: 'max',
      credentials: { username: 'me', password: ' pa ss ' }
    });
  });

  it('rejects names that are unsafe as Firestore id prefixes', () => {
    for (const id of ['Max', 'max-2', 'a', 'a/b', 'x'.repeat(41)]) {
      expectRequestError(() => parseAddRequest({ ...valid, id }), 'invalid-argument');
    }
  });

  it('rejects unknown companies, unknown fields and missing fields', () => {
    expectRequestError(() => parseAddRequest({ ...valid, companyId: 'oneZero' }), 'invalid-argument');
    expectRequestError(
      () => parseAddRequest({ ...valid, credentials: { ...valid.credentials, pin: '1' } }),
      'invalid-argument'
    );
    const missing = expectRequestError(
      () => parseAddRequest({ ...valid, credentials: { username: 'me' } }),
      'invalid-argument'
    );
    expect(missing.message).toBe('Missing: Password.');
  });

  it('rejects empty values without echoing them', () => {
    const error = expectRequestError(
      () => parseAddRequest({ ...valid, credentials: { username: '  ', password: 'x' } }),
      'invalid-argument'
    );
    expect(error.message).toBe('Username must not be empty.');
  });
});

describe('parseUpdateLoginRequest', () => {
  it('accepts a subset of the account company fields', () => {
    expect(
      parseUpdateLoginRequest({ id: 'isracard_main', credentials: { password: 'new' } }, [isracard, max])
    ).toEqual({ id: 'isracard_main', credentials: { password: 'new' } });
  });

  it('rejects an unknown account, a field of another company, and an empty change', () => {
    expectRequestError(() => parseUpdateLoginRequest({ id: 'nope', credentials: { password: 'x' } }, [max]), 'not-found');
    expectRequestError(
      () => parseUpdateLoginRequest({ id: 'max_family', credentials: { card6Digits: '1' } }, [max]),
      'invalid-argument'
    );
    expectRequestError(() => parseUpdateLoginRequest({ id: 'max_family', credentials: {} }, [max]), 'invalid-argument');
  });
});

describe('addAccount / updateLogin / removeAccount', () => {
  it('appends a new account and refuses a duplicate name', () => {
    const request = { id: 'max_2', companyId: 'max', credentials: { username: 'u', password: 'p' } };
    expect(addAccount([isracard], request).map((account) => account.id)).toEqual(['isracard_main', 'max_2']);
    expectRequestError(() => addAccount([max], { ...request, id: 'max_family' }), 'already-exists');
  });

  it('replaces only the given fields and keeps everything else', () => {
    const [updated] = updateLogin([isracard], { id: 'isracard_main', credentials: { password: 'new' } });
    expect(updated).toEqual({ ...isracard, credentials: { ...isracard.credentials, password: 'new' } });
  });

  it('removes an account but never the last one', () => {
    expect(removeAccount([isracard, max], 'max_family')).toEqual([isracard]);
    expectRequestError(() => removeAccount([isracard], 'isracard_main'), 'failed-precondition');
    expectRequestError(() => removeAccount([isracard, max], 'nope'), 'not-found');
  });

  it('parses a request naming one account', () => {
    expect(parseAccountIdRequest({ id: 'max_family' })).toEqual({ id: 'max_family' });
    expectRequestError(() => parseAccountIdRequest({}), 'invalid-argument');
  });

  it('returns a copy of one account login, or not-found', () => {
    const login = loginOf([isracard, max], 'max_family');
    expect(login).toEqual({ username: 'family', password: 'secret-2' });
    login.password = 'changed';
    expect(max.credentials.password).toBe('secret-2');
    expectRequestError(() => loginOf([max], 'nope'), 'not-found');
  });
});
