import { CompanyTypes, ScraperCredentials } from 'israeli-bank-scrapers';

export interface AccountScraperConfig {
  id: string;
  companyId: CompanyTypes;
  invertSign?: boolean;
  credentials: ScraperCredentials;
}

const KNOWN_COMPANY_IDS = new Set<string>(Object.values(CompanyTypes));

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Error messages name the offending entry but never echo credential values.
export function parseAccountConfigs(raw: string, source: string): AccountScraperConfig[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`${source} is not valid JSON`);
  }

  if (!isPlainObject(parsed) || !Array.isArray(parsed.accounts) || parsed.accounts.length === 0) {
    throw new Error(`${source} must contain a non-empty accounts array`);
  }

  const seenIds = new Set<string>();
  return parsed.accounts.map((entry: unknown, index: number) => {
    const where = `${source} accounts[${index}]`;
    if (!isPlainObject(entry)) {
      throw new Error(`${where} must be an object`);
    }
    const { id, companyId, invertSign, credentials } = entry;

    if (typeof id !== 'string' || id.trim() === '') {
      throw new Error(`${where}.id must be a non-empty string`);
    }
    if (seenIds.has(id)) {
      throw new Error(`${where}.id "${id}" is duplicated`);
    }
    seenIds.add(id);

    if (typeof companyId !== 'string' || !KNOWN_COMPANY_IDS.has(companyId)) {
      throw new Error(`${where}.companyId is not a supported israeli-bank-scrapers company`);
    }
    if (invertSign !== undefined && typeof invertSign !== 'boolean') {
      throw new Error(`${where}.invertSign must be a boolean when set`);
    }
    if (!isPlainObject(credentials) || Object.keys(credentials).length === 0) {
      throw new Error(`${where}.credentials must be a non-empty object`);
    }

    return {
      id,
      companyId: companyId as CompanyTypes,
      ...(invertSign !== undefined && { invertSign }),
      credentials: credentials as ScraperCredentials
    };
  });
}
