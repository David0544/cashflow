// Pure display rules for the Admin tab's Bank accounts section. No Firebase or React
// imports; tested in Node.
import { BANK_COMPANIES, type BankCompany } from '../../../functions/src/bank-accounts/api.js';
import type { ScrapeConfigResult, SystemEvent } from '../../../functions/src/system/api.js';

export interface LastScrape {
  atIso: string;
  result: ScrapeConfigResult;
}

/**
 * The newest scrape result for an account among the loaded history events (newest
 * first), or undefined when none of them includes it, e.g. a just-added account.
 */
export function lastScrapeOf(events: SystemEvent[] | undefined, accountId: string): LastScrape | undefined {
  for (const event of events ?? []) {
    if (event.kind === 'scrape') {
      const result = event.details.results[accountId];
      if (result) {
        return { atIso: event.atIso, result };
      }
    }
  }
  return undefined;
}

/** The company with this id, for the add form's fields. */
export function companyById(companyId: string): BankCompany | undefined {
  return BANK_COMPANIES.find((company) => company.id === companyId);
}

/** Companies in the add form's dropdown, sorted by name. */
export const COMPANY_OPTIONS: readonly BankCompany[] = [...BANK_COMPANIES].sort((a, b) =>
  a.name.localeCompare(b.name)
);

/** Only the fields the user typed something into, for a partial login update. */
export function filledFields(values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
}
