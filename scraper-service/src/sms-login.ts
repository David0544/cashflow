// Logs in to a bank's site in a fresh browser, passes the SMS check it gives an unknown
// device, and returns the browser's cookies and localStorage as the device trust (ADR-017).
// Bank-agnostic: each bank is an SmsLoginSite in trust-sites.ts. Never scrapes.
import puppeteer, { type Page } from 'puppeteer';
import type { DeviceTrust, PageGlobals } from './device-trust.js';

/** How to log in to one bank's site and pass its SMS check. Selectors are CSS. */
export interface SmsLoginSite {
  /** The origin whose localStorage the bank keeps its device id in. */
  origin: string;
  loginUrl: string;
  /** The login inputs, each with the BANK_CREDENTIALS key typed into it. */
  fields: Array<{ selector: string; credential: string }>;
  submit: string;
  sms: {
    /** What opens when the bank asks for a code. */
    form: string;
    /** One input per digit, or a single input for the whole code. */
    inputs: string;
    submit: string;
    /** What the bank shows when it refuses a code. */
    error: string;
  };
  /** Parts of the URL once logged in (it can carry extra query parameters). */
  homePaths: string[];
}

/** Returns the SMS code; `refused` is true when the bank refused the previous one. */
export type AskCode = (refused: boolean) => Promise<string>;

export const MAX_CODE_ATTEMPTS = 3;

const CHROME_ARGS = ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu'];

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

async function typeCode(page: Page, site: SmsLoginSite, code: string): Promise<void> {
  const inputs = await page.$$(site.sms.inputs);
  if (inputs.length === 0) {
    throw new Error('The SMS code box has no inputs: the bank changed its page');
  }
  for (const [index, input] of inputs.entries()) {
    await input.click({ count: 3 });
    await input.type(inputs.length === 1 ? code : (code[index] ?? ''));
  }
  await page.click(site.sms.submit);
}

export async function loginWithSmsCode(
  site: SmsLoginSite,
  credentials: Record<string, string>,
  askCode: AskCode,
  log: (message: string) => void = () => {}
): Promise<DeviceTrust> {
  const atHome = (page: Page): boolean => site.homePaths.some((path) => page.url().includes(path));
  const browser = await puppeteer.launch({ headless: true, args: CHROME_ARGS });
  try {
    const page = await browser.newPage();
    log('Opening the login page');
    await page.goto(site.loginUrl, { waitUntil: 'networkidle2' });
    for (const field of site.fields) {
      await page.waitForSelector(field.selector);
      await page.type(field.selector, credentials[field.credential] ?? '');
    }
    await page.click(site.submit);

    const asked = await waitFor('the SMS code box or the home page', 30000, async () =>
      atHome(page) ? 'home' : (await page.$(site.sms.form)) ? 'sms' : undefined
    );
    if (asked === 'home') {
      log('The bank did not ask for an SMS code; saving this login anyway');
    }

    let refused = false;
    for (let attempt = 1; asked === 'sms' && !atHome(page); attempt++) {
      if (attempt > MAX_CODE_ATTEMPTS) {
        throw new Error(`The bank refused ${MAX_CODE_ATTEMPTS} codes`);
      }
      await typeCode(page, site, (await askCode(refused)).replace(/\D/g, ''));
      // An accepted code closes the box and leaves for the home page; a refused one shows
      // an error under it, or leaves it open.
      const outcome = await waitFor('the bank to check the code', 20000, async () =>
        !(await page.$(site.sms.form)) ? 'accepted' : (await page.$(site.sms.error)) ? 'refused' : undefined
      ).catch(() => 'refused');
      refused = outcome === 'refused';
      if (!refused) {
        await waitFor('the home page', 30000, async () => (atHome(page) ? true : undefined));
      } else {
        log('The bank refused the code');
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
    return { savedAt: new Date().toISOString(), origin: site.origin, cookies: await browser.cookies(), localStorage };
  } finally {
    await browser.close();
  }
}
