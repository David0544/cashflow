// The Admin tab's bank list (functions/src/bank-accounts/api.ts) is a hand-made copy of
// israeli-bank-scrapers' SCRAPERS table, since the functions cannot import the library.
// This test lives here, next to the library, and fails when an upgrade changes a login.
import { SCRAPERS } from 'israeli-bank-scrapers';
import { describe, expect, it } from 'vitest';
import { BANK_COMPANIES } from '../../functions/src/bank-accounts/api.js';

// Not offered in the Admin tab, on purpose.
const LEFT_OUT = new Set([
  'oneZero', // needs a one-time SMS code at login
  'hapoalimBeOnline' // same login as hapoalim, an older site
]);

describe('BANK_COMPANIES', () => {
  const scrapers = SCRAPERS as Record<string, { loginFields: string[] }>;

  it('asks each company for exactly the login fields the scraper needs', () => {
    for (const company of BANK_COMPANIES) {
      expect(scrapers[company.id], company.id).toBeDefined();
      expect(company.fields.map((field) => field.key).sort(), company.id).toEqual(
        [...scrapers[company.id].loginFields].sort()
      );
    }
  });

  it('covers every company the scraper supports, except those left out on purpose', () => {
    const offered = new Set(BANK_COMPANIES.map((company) => company.id));
    const missing = Object.keys(scrapers).filter((id) => !offered.has(id) && !LEFT_OUT.has(id));
    expect(missing).toEqual([]);
  });

  it('marks every password field as secret', () => {
    for (const company of BANK_COMPANIES) {
      const password = company.fields.find((field) => field.key === 'password');
      expect(password?.secret, company.id).toBe(true);
    }
  });
});
