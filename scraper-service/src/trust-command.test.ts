import { describe, expect, it, vi } from 'vitest';
import type { AccountScraperConfig } from './config.js';
import type { DeviceTrust } from './device-trust.js';
import type { SmsLoginSite } from './sms-login.js';
import { runTrust, type TrustDeps } from './trust-command.js';

const SITE = { loginUrl: 'https://bank.example/login' } as SmsLoginSite;
const TRUST: DeviceTrust = { savedAt: '2026-12-23T20:00:00.000Z', origin: 'https://bank.example', cookies: [], localStorage: {} };
const CONFIGS = [
  { id: 'poalim', companyId: 'hapoalim', credentials: { userCode: 'me', password: 'secret' } },
  { id: 'max_card', companyId: 'max', credentials: { username: 'me', password: 'secret' } }
] as AccountScraperConfig[];

function deps(overrides: Partial<TrustDeps> = {}) {
  const steps: Array<[string, boolean]> = [];
  const d: TrustDeps = {
    loadAccountConfigs: async () => CONFIGS,
    sites: { hapoalim: SITE },
    // Asks for one code, as a bank that sends an SMS does.
    login: vi.fn(async (_site, _credentials, askCode) => {
      await askCode(false);
      return TRUST;
    }),
    saveTrust: vi.fn(async () => {}),
    setStep: vi.fn(async (step, codeRefused) => {
      steps.push([step, codeRefused]);
    }),
    waitForCode: vi.fn(async () => '123456'),
    ...overrides
  };
  return { d, steps };
}

describe('runTrust', () => {
  it('logs in with the account credentials, waits for the code, and saves the trust under the bank', async () => {
    const { d, steps } = deps();
    await runTrust('poalim', d);
    expect(d.login).toHaveBeenCalledWith(SITE, { userCode: 'me', password: 'secret' }, expect.any(Function));
    expect(steps).toEqual([
      ['logging-in', false],
      ['waiting-for-code', false]
    ]);
    expect(d.saveTrust).toHaveBeenCalledWith('hapoalim', TRUST);
  });

  it('tells the dashboard when the bank refused a code', async () => {
    const { d, steps } = deps({
      login: vi.fn(async (_site, _credentials, askCode) => {
        await askCode(false);
        await askCode(true);
        return TRUST;
      })
    });
    await runTrust('poalim', d);
    expect(steps.at(-1)).toEqual(['waiting-for-code', true]);
    expect(d.waitForCode).toHaveBeenCalledTimes(2);
  });

  it('fails without saving when no code came in time', async () => {
    const { d } = deps({ waitForCode: vi.fn(async () => null) });
    await expect(runTrust('poalim', d)).rejects.toThrow('No SMS code was entered within 5 minutes');
    expect(d.saveTrust).not.toHaveBeenCalled();
  });

  it('refuses an unknown account and a bank with no trust login, before logging in', async () => {
    const { d } = deps();
    await expect(runTrust('nope', d)).rejects.toThrow('No login named nope');
    await expect(runTrust('max_card', d)).rejects.toThrow('max has no device trust login');
    expect(d.login).not.toHaveBeenCalled();
  });
});
