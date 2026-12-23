import { readFile, rename, writeFile } from 'node:fs/promises';
import { posix } from 'node:path';
import type { CookieData, Page } from 'puppeteer';

// A bank that sends an SMS code to an unknown browser recognizes a device by its cookies
// and localStorage. A trust command (or dist/trust-device.js) saves them after a login with
// the code; each scrape then restores them before the login, so the bank sees a known device.
export interface DeviceTrust {
  savedAt: string;
  /** The origin the localStorage entries belong to, e.g. https://login.bankhapoalim.co.il */
  origin: string;
  cookies: CookieData[];
  localStorage: Record<string, string>;
}

/** The browser globals used by code that runs inside the bank's page (no DOM types here). */
export type PageGlobals = {
  location: { origin: string };
  localStorage: {
    length: number;
    key(index: number): string | null;
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
  };
};

/** The trust file of a company, or undefined when trust files are not set up (local runs). */
export function trustFilePath(companyId: string, dir: string | undefined): string | undefined {
  return dir ? posix.join(dir, `${companyId}.json`) : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseDeviceTrust(raw: string, source: string): DeviceTrust {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${source} is not valid JSON`);
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.savedAt !== 'string' ||
    typeof parsed.origin !== 'string' ||
    !Array.isArray(parsed.cookies) ||
    !isRecord(parsed.localStorage) ||
    !Object.values(parsed.localStorage).every((value) => typeof value === 'string')
  ) {
    throw new Error(`${source} is not a device trust file`);
  }
  return parsed as unknown as DeviceTrust;
}

/** Only the fields Chrome accepts back; it rejects an expiry that has passed or is a session's -1. */
export function toCookieData(cookie: CookieData, nowSeconds: number): CookieData {
  const { name, value, domain, path, secure, httpOnly, sameSite, expires } = cookie;
  return {
    name,
    value,
    domain,
    path,
    secure,
    httpOnly,
    sameSite,
    ...(typeof expires === 'number' && expires > nowSeconds && { expires })
  };
}

/** The saved trust, or undefined when the company has none. */
export async function loadDeviceTrust(path: string | undefined): Promise<DeviceTrust | undefined> {
  if (!path) {
    return undefined;
  }
  let raw: string;
  try {
    raw = await readFile(path, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return undefined;
    }
    throw error;
  }
  return parseDeviceTrust(raw, path);
}

export async function saveDeviceTrust(path: string, trust: DeviceTrust): Promise<void> {
  // The file is a login key: readable by its owner only, and swapped in whole so a scrape
  // never reads half of it.
  const temporary = `${path}.tmp`;
  await writeFile(temporary, JSON.stringify(trust, null, 2), { mode: 0o600 });
  await rename(temporary, path);
}

export async function applyDeviceTrust(page: Page, trust: DeviceTrust): Promise<void> {
  const nowSeconds = Date.now() / 1000;
  await page.browser().setCookie(...trust.cookies.map((cookie) => toCookieData(cookie, nowSeconds)));
  // localStorage exists only inside a page of its origin, so it is written as each page of
  // that origin starts. Keys the bank's page already set are left alone.
  await page.evaluateOnNewDocument(
    (origin: string, entries: Record<string, string>) => {
      const { location, localStorage } = globalThis as unknown as PageGlobals;
      if (location.origin !== origin) {
        return;
      }
      for (const [key, value] of Object.entries(entries)) {
        if (localStorage.getItem(key) === null) {
          localStorage.setItem(key, value);
        }
      }
    },
    trust.origin,
    trust.localStorage
  );
}
