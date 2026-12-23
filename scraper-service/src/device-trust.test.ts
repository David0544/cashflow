import { mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  loadDeviceTrust,
  parseDeviceTrust,
  saveDeviceTrust,
  toCookieData,
  trustFilePath,
  type DeviceTrust
} from './device-trust.js';

const TRUST: DeviceTrust = {
  savedAt: '2026-12-23T20:00:00.000Z',
  origin: 'https://login.bankhapoalim.co.il',
  cookies: [{ name: 'device', value: 'abc', domain: '.bankhapoalim.co.il', path: '/' }],
  localStorage: { deviceId: '42' }
};

describe('trustFilePath', () => {
  it('names one file per company inside the trust folder', () => {
    expect(trustFilePath('hapoalim', '/trust')).toBe('/trust/hapoalim.json');
  });

  it('is undefined when no trust folder is set, as in local runs', () => {
    expect(trustFilePath('hapoalim', undefined)).toBeUndefined();
    expect(trustFilePath('hapoalim', '')).toBeUndefined();
  });
});

describe('parseDeviceTrust', () => {
  it('reads a saved trust file', () => {
    expect(parseDeviceTrust(JSON.stringify(TRUST), 'trust.json')).toEqual(TRUST);
  });

  it('refuses text that is not JSON', () => {
    expect(() => parseDeviceTrust('{', 'trust.json')).toThrow('trust.json is not valid JSON');
  });

  it.each([
    ['without cookies', { ...TRUST, cookies: undefined }],
    ['without an origin', { ...TRUST, origin: undefined }],
    ['with a localStorage value that is not text', { ...TRUST, localStorage: { deviceId: 42 } }]
  ])('refuses a file %s', (_case, value) => {
    expect(() => parseDeviceTrust(JSON.stringify(value), 'trust.json')).toThrow(
      'trust.json is not a device trust file'
    );
  });
});

describe('toCookieData', () => {
  const NOW = 1_800_000_000;
  const COOKIE = {
    name: 'device',
    value: 'abc',
    domain: '.bankhapoalim.co.il',
    path: '/',
    secure: true,
    httpOnly: true,
    sameSite: 'Lax' as const
  };

  it('keeps a future expiry', () => {
    expect(toCookieData({ ...COOKIE, expires: NOW + 60 }, NOW)).toEqual({ ...COOKIE, expires: NOW + 60 });
  });

  it('drops the -1 of a session cookie and an expiry that has passed, which Chrome refuses', () => {
    expect(toCookieData({ ...COOKIE, expires: -1 }, NOW)).toEqual(COOKIE);
    expect(toCookieData({ ...COOKIE, expires: NOW - 60 }, NOW)).toEqual(COOKIE);
  });

  it('drops fields Chrome does not take back', () => {
    const saved = { ...COOKIE, size: 9, session: false, priority: 'Medium' } as Parameters<typeof toCookieData>[0];
    expect(toCookieData(saved, NOW)).toEqual(COOKIE);
  });
});

describe('saveDeviceTrust and loadDeviceTrust', () => {
  it('round-trips a trust file', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'trust-')), 'hapoalim.json');
    await saveDeviceTrust(path, TRUST);
    expect(await loadDeviceTrust(path)).toEqual(TRUST);
  });

  it('writes the file for its owner only', async () => {
    // Windows has no Unix permission bits; the container is Linux.
    if (process.platform === 'win32') {
      return;
    }
    const path = join(await mkdtemp(join(tmpdir(), 'trust-')), 'hapoalim.json');
    await saveDeviceTrust(path, TRUST);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
  });

  it('loads nothing for a company that has no trust file', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'trust-'));
    expect(await loadDeviceTrust(join(dir, 'hapoalim.json'))).toBeUndefined();
    expect(await loadDeviceTrust(undefined)).toBeUndefined();
  });

  it('fails on a damaged trust file instead of scraping without it', async () => {
    const path = join(await mkdtemp(join(tmpdir(), 'trust-')), 'hapoalim.json');
    await writeFile(path, 'not json');
    await expect(loadDeviceTrust(path)).rejects.toThrow('is not valid JSON');
    expect(await readFile(path, 'utf8')).toBe('not json');
  });
});
