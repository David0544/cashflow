import { createScraper } from 'israeli-bank-scrapers';
import type { AccountScraperConfig } from './config.js';
import { applyDeviceTrust, loadDeviceTrust, trustFilePath } from './device-trust.js';

type ScraperInstance = ReturnType<typeof createScraper>;
type ScrapeOutcome = Awaited<ReturnType<ScraperInstance['scrape']>>;
export type ScrapedAccount = NonNullable<ScrapeOutcome['accounts']>[number];

export async function scrapeAccount(
  config: AccountScraperConfig,
  startDate: Date
): Promise<ScrapedAccount[]> {
  // DEVICE_TRUST_DIR is set in the Docker image only (ADR-017).
  const trust = await loadDeviceTrust(trustFilePath(config.companyId, process.env.DEVICE_TRUST_DIR));

  const scraper = createScraper({
    companyId: config.companyId,
    startDate,
    combineInstallments: false,
    showBrowser: false,
    // Cloud Run has a small /dev/shm; passing --disable-dev-shm-usage avoids crashes.
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu'
    ],
    timeout: 90000,
    ...(trust && { preparePage: (page) => applyDeviceTrust(page, trust) })
  });

  const result = await scraper.scrape(config.credentials);
  if (!result.success) {
    throw new Error(
      `Scrape failed for ${config.id} (${config.companyId}): ${result.errorType ?? 'unknown'} - ${result.errorMessage ?? ''}`
    );
  }

  return result.accounts ?? [];
}
