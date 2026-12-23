// One-time, by hand, inside the scraper container (ADR-017): logs in to Bank Hapoalim, asks
// in the terminal for the SMS code the bank sends to an unknown device, and saves the
// browser's cookies and localStorage as the device trust that every later scrape restores.
// Run again when Hapoalim scrapes start timing out at the login. Steps: docs/DEPLOYMENT.md.
// Usage: node dist/hapoalim-trust.js [accountId]   (accountId: only with two Hapoalim logins)
import { createInterface } from 'node:readline/promises';
import puppeteer, { type Page } from 'puppeteer';
import { saveDeviceTrust, trustFilePath, type PageGlobals } from './device-trust.js';
import { loadAccountConfigs } from './secrets.js';

const ORIGIN = 'https://login.bankhapoalim.co.il';
const LOGIN_URL = `${ORIGIN}/cgi-bin/poalwwwc?reqName=getLogonPage`;
// The SMS box opens over the login page without changing its URL. Selectors from
// israeli-bank-scrapers PR #1200, which handled the same box.
const SMS_FORM = 'form.auth-otp-login';
const SMS_SUBMIT = '.btn-red_1';
const SMS_ERROR = '.errors-rb .error-message, .auth-otp-login .error';
// The homepage URL can carry extra query parameters, so only these parts are matched.
const HOME_PATHS = ['/portalserver/HomePage', '/ng-portals-bt/rb/he/homepage', '/ng-portals/rb/he/homepage'];
const MAX_CODE_ATTEMPTS = 3;

/** Polls check every second until it returns a value, or throws after timeoutMs. */
async function waitFor<T>(what: string, timeoutMs: number, check: () => Promise<T | undefined>): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    // A check can throw while the page navigates; the next poll sees the new page.
    const result = await check().catch(() => undefined);
    if (result !== undefined) {
      return result;
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const atHome = (page: Page): boolean => HOME_PATHS.some((path) => page.url().includes(path));

async function typeSmsCode(page: Page, code: string): Promise<void> {
  // One box per digit.
  const boxes = await page.$$(`${SMS_FORM} input[type="text"]`);
  for (const [index, box] of boxes.entries()) {
    await box.click({ count: 3 });
    await box.type(code[index] ?? '');
  }
  await page.click(SMS_SUBMIT);
}

async function main(): Promise<void> {
  const path = trustFilePath('hapoalim', process.env.DEVICE_TRUST_DIR);
  if (!path) {
    throw new Error('DEVICE_TRUST_DIR is not set: run this inside the scraper container');
  }

  const accountId = process.argv[2];
  const accounts = (await loadAccountConfigs()).filter(
    (config) => config.companyId === 'hapoalim' && (!accountId || config.id === accountId)
  );
  if (accounts.length !== 1) {
    throw new Error(
      accounts.length === 0
        ? 'No Hapoalim login in BANK_CREDENTIALS matches'
        : `Several Hapoalim logins; name one: ${accounts.map((config) => config.id).join(', ')}`
    );
  }
  const { userCode, password } = accounts[0].credentials as { userCode: string; password: string };

  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
  });
  try {
    const page = await browser.newPage();
    console.log('Opening the Hapoalim login...');
    await page.goto(LOGIN_URL, { waitUntil: 'networkidle2' });
    await page.waitForSelector('#userCode');
    await page.type('#userCode', userCode);
    await page.type('#password', password);
    await page.click('.login-btn');

    const asked = await waitFor('the SMS box or the homepage', 30000, async () =>
      atHome(page) ? 'home' : (await page.$(SMS_FORM)) ? 'sms' : undefined
    );
    if (asked === 'home') {
      console.log('Hapoalim did not ask for an SMS code; saving this login anyway.');
    }

    for (let attempt = 1; asked === 'sms' && !atHome(page); attempt++) {
      if (attempt > MAX_CODE_ATTEMPTS) {
        throw new Error(`The bank refused ${MAX_CODE_ATTEMPTS} codes`);
      }
      const code = (await terminal.question('Enter the SMS code from Hapoalim: ')).replace(/\D/g, '');
      await typeSmsCode(page, code);
      // An accepted code closes the box (and leaves for the homepage); a wrong one shows
      // an error under it, or leaves it open.
      const outcome = await waitFor('the bank to check the code', 20000, async () =>
        !(await page.$(SMS_FORM)) ? 'accepted' : (await page.$(SMS_ERROR)) ? 'refused' : undefined
      ).catch(() => 'refused');
      if (outcome === 'accepted') {
        await waitFor('the homepage', 30000, async () => (atHome(page) ? true : undefined));
      } else {
        console.log('The bank did not accept that code. Try again (a new SMS may have been sent).');
      }
    }

    const localStorage = await page.evaluate(() => {
      const { localStorage: storage } = globalThis as unknown as PageGlobals;
      const entries: Record<string, string> = {};
      for (let index = 0; index < storage.length; index++) {
        const key = storage.key(index);
        if (key !== null) {
          entries[key] = storage.getItem(key) ?? '';
        }
      }
      return entries;
    });
    await saveDeviceTrust(path, {
      savedAt: new Date().toISOString(),
      origin: ORIGIN,
      cookies: await browser.cookies(),
      localStorage
    });
    console.log(`Saved the device trust to ${path}. Hapoalim scrapes will use it from now on.`);
  } finally {
    terminal.close();
    await browser.close();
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
