import { SecretManagerServiceClient } from '@google-cloud/secret-manager';
import { CompanyTypes, ScraperCredentials } from 'israeli-bank-scrapers';

export interface AccountScraperConfig {
  id: string;
  companyId: CompanyTypes;
  invertSign?: boolean;
  credentials: ScraperCredentials;
}

const secretClient = new SecretManagerServiceClient();

export async function loadAccountConfigs(
  projectId: string,
  secretId = 'BANK_CREDENTIALS'
): Promise<AccountScraperConfig[]> {
  const name = `projects/${projectId}/secrets/${secretId}/versions/latest`;
  const [version] = await secretClient.accessSecretVersion({ name });
  const payloadData = version.payload?.data;
  const raw =
    typeof payloadData === 'string'
      ? payloadData
      : payloadData
        ? Buffer.from(payloadData).toString('utf8')
        : undefined;
  
  if (!raw) {
    throw new Error(`Secret ${secretId} payload is empty`);
  }

  const parsed = JSON.parse(raw) as { accounts?: AccountScraperConfig[] };
  if (!Array.isArray(parsed.accounts) || parsed.accounts.length === 0) {
    throw new Error(`Secret ${secretId} must contain a non-empty accounts array`);
  }

  return parsed.accounts;
}
