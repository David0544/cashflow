// The terminal way to renew a device trust (ADR-017), for when the dashboard cannot be used:
// run inside the scraper container, it asks for the SMS code here. The dashboard's Trust
// device button runs the same steps.
// Usage: node dist/trust-device.js [accountId]   (accountId: when several logins need a trust)
import { createInterface } from 'node:readline/promises';
import { saveDeviceTrust, trustFilePath } from './device-trust.js';
import { loadAccountConfigs } from './secrets.js';
import { loginWithSmsCode } from './sms-login.js';
import { runTrust } from './trust-command.js';
import { TRUST_SITES } from './trust-sites.js';

async function main(): Promise<void> {
  if (!process.env.DEVICE_TRUST_DIR) {
    throw new Error('DEVICE_TRUST_DIR is not set: run this inside the scraper container');
  }
  const configs = await loadAccountConfigs();
  const candidates = configs.filter((config) => config.companyId in TRUST_SITES).map((config) => config.id);
  const accountId = process.argv[2] ?? (candidates.length === 1 ? candidates[0] : undefined);
  if (!accountId) {
    throw new Error(`Name the account: ${candidates.join(', ') || 'no login needs a device trust'}`);
  }

  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    await runTrust(accountId, {
      loadAccountConfigs: async () => configs,
      sites: TRUST_SITES,
      login: (site, credentials, askCode) => loginWithSmsCode(site, credentials, askCode, console.log),
      saveTrust: async (companyId, trust) => {
        const path = trustFilePath(companyId, process.env.DEVICE_TRUST_DIR)!;
        await saveDeviceTrust(path, trust);
        console.log(`Saved the device trust to ${path}. ${accountId} scrapes will use it from now on.`);
      },
      setStep: async (_step, codeRefused) => {
        if (codeRefused) {
          console.log('The bank did not accept that code. Enter the new one.');
        }
      },
      waitForCode: () => terminal.question('Enter the SMS code: ')
    });
  } finally {
    terminal.close();
  }
}

main().then(
  // The Secret Manager client keeps a connection open; nothing else is left to wait for.
  () => process.exit(0),
  (error: unknown) => {
    console.error(`Failed: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
);
