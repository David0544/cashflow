// Manual live check: runs the real scraper from this machine, with no Firestore writes.
// Credentials come from scraper-service/.local/credentials.json (same JSON as the
// BANK_CREDENTIALS secret, git-ignored). Build first: npm run build.
// Usage (repo root): node scraper-service/scripts/local-scrape.mjs [lookbackDays=14]
import { readFile } from 'node:fs/promises';
import { parseAccountConfigs } from '../dist/config.js';
import { scrapeAccount } from '../dist/scraper.js';

const credentialsPath = new URL('../.local/credentials.json', import.meta.url);
const lookbackDays = Number(process.argv[2] ?? 14);
const startDate = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);

const configs = parseAccountConfigs(await readFile(credentialsPath, 'utf8'), 'local credentials file');

for (const config of configs) {
  console.log(`\n${config.id} (${config.companyId}) from ${startDate.toISOString().slice(0, 10)}...`);
  try {
    const accounts = await scrapeAccount(config, startDate);
    for (const account of accounts) {
      const txns = account.txns ?? [];
      const sample = txns.find((t) => t.type === 'normal' && t.chargedAmount !== 0);
      console.log(`  account ...${String(account.accountNumber).slice(-4)}: ${txns.length} transactions`);
      if (sample) {
        // Purchases should be negative; positive means this config needs invertSign: true.
        console.log(`  sample purchase chargedAmount sign: ${sample.chargedAmount < 0 ? 'negative' : 'positive'}`);
      }
    }
    console.log('  OK');
  } catch (error) {
    console.log(`  FAILED: ${error instanceof Error ? error.message : String(error)}`);
  }
}
