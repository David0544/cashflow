import { createScraper } from 'israeli-bank-scrapers';
import { AccountScraperConfig } from './secrets.js';

type ScraperInstance = ReturnType<typeof createScraper>;
type ScrapeOutcome = Awaited<ReturnType<ScraperInstance['scrape']>>;
export type ScrapedAccount = NonNullable<ScrapeOutcome['accounts']>[number];

export async function scrapeAccount(
  config: AccountScraperConfig,
  lookbackMonths = 2
): Promise<ScrapedAccount[]> {
  const startDate = new Date();
  startDate.setMonth(startDate.getMonth() - lookbackMonths);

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
    timeout: 90000
  });

  const result = await scraper.scrape(config.credentials);
  if (!result.success) {
    throw new Error(
      `Scrape failed for ${config.id} (${config.companyId}): ${result.errorType ?? 'unknown'} - ${result.errorMessage ?? ''}`
    );
  }

  return result.accounts ?? [];
}
