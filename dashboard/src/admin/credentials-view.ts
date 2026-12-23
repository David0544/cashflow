// Pure display rules for the Settings tab's Account credentials section. No Firebase or React
// imports; tested in Node.
import { BANK_COMPANIES, type BankCompany } from '../../../functions/src/credentials/api.js';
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

// Same rule as the functions (functions/src/credentials/logic.ts): the name is part of
// Firestore document ids, which are case-sensitive, so one lowercase form avoids "Cal" and
// "cal" becoming two accounts.
const NAME_MAX_LENGTH = 40;

/**
 * Turns typed text into a valid account name as the user types: lowercase, spaces and
 * dashes become "_", other characters are dropped. "Cal David" → "cal_david".
 */
export function toAccountName(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, NAME_MAX_LENGTH);
}

/**
 * Default name when a bank is chosen: the company id in lowercase ("visacal"), with a
 * number appended when an account already uses it ("visacal_2").
 */
export function suggestAccountName(companyId: string, existingIds: readonly string[]): string {
  const base = toAccountName(companyId);
  const taken = new Set(existingIds);
  if (!taken.has(base)) return base;
  let n = 2;
  while (taken.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

/** A revealed login hides itself again after this long. */
export const REVEAL_SECONDS = 30;

export interface LoginLine {
  label: string;
  value: string;
}

/**
 * A revealed login as label/value lines, in the order the bank's form asks for them.
 * Stored keys the company table does not know (or an unknown company) follow, by key.
 */
export function loginLines(company: BankCompany | undefined, credentials: Record<string, string>): LoginLine[] {
  const known = company?.fields.filter((field) => field.key in credentials) ?? [];
  const knownKeys = new Set(known.map((field) => field.key));
  return [
    ...known.map((field) => ({ label: field.label, value: credentials[field.key] })),
    ...Object.keys(credentials)
      .filter((key) => !knownKeys.has(key))
      .map((key) => ({ label: key, value: credentials[key] }))
  ];
}

/** Only the fields the user typed something into, for a partial login update. */
export function filledFields(values: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== ''));
}
