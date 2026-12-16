import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AccountScraperConfig } from './config.js';

const mocks = vi.hoisted(() => ({ scrape: vi.fn(), createScraper: vi.fn() }));

vi.mock('israeli-bank-scrapers', () => ({ createScraper: mocks.createScraper }));

const { scrapeAccount } = await import('./scraper.js');

const SECRET = 'super-secret-password';
const CONFIG = {
  id: 'max_card',
  companyId: 'max',
  credentials: { username: 'me', password: SECRET }
} as AccountScraperConfig;
const START = new Date('2026-12-01T00:00:00.000Z');

beforeEach(() => {
  mocks.scrape.mockReset();
  mocks.createScraper.mockReset().mockReturnValue({ scrape: mocks.scrape });
});

describe('scrapeAccount', () => {
  it('creates a headless scraper for the configured company and start date', async () => {
    mocks.scrape.mockResolvedValue({ success: true, accounts: [] });

    await scrapeAccount(CONFIG, START);

    expect(mocks.createScraper).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'max',
        startDate: START,
        combineInstallments: false,
        showBrowser: false,
        args: expect.arrayContaining(['--no-sandbox', '--disable-dev-shm-usage'])
      })
    );
    expect(mocks.scrape).toHaveBeenCalledWith(CONFIG.credentials);
  });

  it('returns the scraped accounts, or an empty list when none are reported', async () => {
    const accounts = [{ accountNumber: '1234', txns: [] }];
    mocks.scrape.mockResolvedValueOnce({ success: true, accounts });
    mocks.scrape.mockResolvedValueOnce({ success: true });

    expect(await scrapeAccount(CONFIG, START)).toBe(accounts);
    expect(await scrapeAccount(CONFIG, START)).toEqual([]);
  });

  it('throws a descriptive error on failure without leaking credentials', async () => {
    mocks.scrape.mockResolvedValue({
      success: false,
      errorType: 'INVALID_PASSWORD',
      errorMessage: 'Login rejected'
    });

    const error = await scrapeAccount(CONFIG, START).catch((err: unknown) => err);

    expect(String(error)).toContain('max_card (max): INVALID_PASSWORD - Login rejected');
    expect(String(error)).not.toContain(SECRET);
  });
});
