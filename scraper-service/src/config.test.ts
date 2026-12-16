import { describe, expect, it } from 'vitest';
import { parseAccountConfigs } from './config.js';

const SOURCE = 'Secret TEST';

function payload(accounts: unknown): string {
  return JSON.stringify({ accounts });
}

describe('parseAccountConfigs', () => {
  it('parses valid account entries', () => {
    const configs = parseAccountConfigs(
      payload([
        { id: 'leumi_main', companyId: 'leumi', credentials: { username: 'u', password: 'p' } },
        { id: 'max_card', companyId: 'max', invertSign: true, credentials: { username: 'u', password: 'p' } }
      ]),
      SOURCE
    );

    expect(configs.map((c) => c.id)).toEqual(['leumi_main', 'max_card']);
    expect(configs[0]).not.toHaveProperty('invertSign');
    expect(configs[1].invertSign).toBe(true);
  });

  it('rejects malformed JSON and missing or empty accounts', () => {
    expect(() => parseAccountConfigs('{not json', SOURCE)).toThrow('is not valid JSON');
    expect(() => parseAccountConfigs('{}', SOURCE)).toThrow('non-empty accounts array');
    expect(() => parseAccountConfigs(payload([]), SOURCE)).toThrow('non-empty accounts array');
  });

  it('rejects unknown company IDs, duplicate IDs, and bad field types', () => {
    const creds = { username: 'u', password: 'p' };
    expect(() =>
      parseAccountConfigs(payload([{ id: 'a', companyId: 'nope', credentials: creds }]), SOURCE)
    ).toThrow('accounts[0].companyId');
    expect(() =>
      parseAccountConfigs(
        payload([
          { id: 'a', companyId: 'max', credentials: creds },
          { id: 'a', companyId: 'leumi', credentials: creds }
        ]),
        SOURCE
      )
    ).toThrow('accounts[1].id "a" is duplicated');
    expect(() =>
      parseAccountConfigs(
        payload([{ id: 'a', companyId: 'max', invertSign: 'yes', credentials: creds }]),
        SOURCE
      )
    ).toThrow('invertSign must be a boolean');
    expect(() =>
      parseAccountConfigs(payload([{ id: 'a', companyId: 'max', credentials: {} }]), SOURCE)
    ).toThrow('credentials must be a non-empty object');
  });

  it('never includes credential values in error messages', () => {
    const secret = 'super-secret-password';
    try {
      parseAccountConfigs(
        payload([{ id: 'a', companyId: 'bogus', credentials: { password: secret } }]),
        SOURCE
      );
      expect.unreachable();
    } catch (err) {
      expect(String(err)).not.toContain(secret);
    }
  });
});
