// The dashboard shows Trust device for the banks in DEVICE_TRUST_COMPANIES, a list the
// functions keep because they cannot import the scraper; this test keeps it in step.
import { CompanyTypes } from 'israeli-bank-scrapers';
import { describe, expect, it } from 'vitest';
import { DEVICE_TRUST_COMPANIES, TRUST_CODE_WAIT_MINUTES } from '../../functions/src/commands/api.js';
import { CODE_WAIT_MINUTES } from './trust-command.js';
import { TRUST_SITES } from './trust-sites.js';

describe('TRUST_SITES', () => {
  it('has a login for exactly the banks the dashboard offers Trust device for', () => {
    expect(Object.keys(TRUST_SITES).sort()).toEqual([...DEVICE_TRUST_COMPANIES].sort());
  });

  it('names only companies the scraper library knows', () => {
    const known = new Set<string>(Object.values(CompanyTypes));
    expect(Object.keys(TRUST_SITES).filter((id) => !known.has(id))).toEqual([]);
  });

  it('fills a login field for each credential it types', () => {
    for (const [companyId, site] of Object.entries(TRUST_SITES)) {
      expect(site.fields.length, companyId).toBeGreaterThan(0);
      expect(site.homePaths.length, companyId).toBeGreaterThan(0);
    }
  });

  it('waits for the code as long as the dashboard says', () => {
    expect(CODE_WAIT_MINUTES).toBe(TRUST_CODE_WAIT_MINUTES);
  });
});
