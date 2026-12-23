// Runs a trust command (ADR-017): logs in to the account's bank, hands the dashboard's SMS
// code to it, and saves the device trust. I/O is injected so the steps are unit-tested
// without Firestore or a browser; index.ts wires the real calls.
import type { TrustStep } from '@finance-lab/shared';
import type { AccountScraperConfig } from './config.js';
import type { DeviceTrust } from './device-trust.js';
import type { AskCode, SmsLoginSite } from './sms-login.js';

/** How long to wait for each code; TRUST_CODE_WAIT_MINUTES in functions/src/commands/api.ts. */
export const CODE_WAIT_MINUTES = 5;

export interface TrustDeps {
  loadAccountConfigs(): Promise<AccountScraperConfig[]>;
  sites: Record<string, SmsLoginSite>;
  login(site: SmsLoginSite, credentials: Record<string, string>, askCode: AskCode): Promise<DeviceTrust>;
  saveTrust(companyId: string, trust: DeviceTrust): Promise<void>;
  setStep(step: TrustStep, codeRefused: boolean): Promise<void>;
  /** The code the admin typed, or null when none came within CODE_WAIT_MINUTES. */
  waitForCode(): Promise<string | null>;
}

export async function runTrust(accountId: string, deps: TrustDeps): Promise<void> {
  const config = (await deps.loadAccountConfigs()).find((candidate) => candidate.id === accountId);
  if (!config) {
    throw new Error(`No login named ${accountId}`);
  }
  const site = deps.sites[config.companyId];
  if (!site) {
    throw new Error(`${config.companyId} has no device trust login`);
  }

  await deps.setStep('logging-in', false);
  const trust = await deps.login(site, config.credentials as Record<string, string>, async (refused) => {
    await deps.setStep('waiting-for-code', refused);
    const code = await deps.waitForCode();
    if (code === null) {
      throw new Error(`No SMS code was entered within ${CODE_WAIT_MINUTES} minutes`);
    }
    return code;
  });
  await deps.saveTrust(config.companyId, trust);
}
