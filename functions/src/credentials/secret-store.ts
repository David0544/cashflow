// Reads and writes the BANK_CREDENTIALS secret, the one place bank logins are stored
// (ADR-002). The scraper reads its latest version at every run, so a change reaches the
// next scrape without touching the NAS.
import { SecretManagerServiceClient } from '@google-cloud/secret-manager';
import * as logger from 'firebase-functions/logger';
import { parseStoredAccounts, serializeAccounts, type StoredAccount } from './logic.js';

const SECRET_ID = 'BANK_CREDENTIALS';
const client = new SecretManagerServiceClient();

async function secretPath(): Promise<string> {
  const projectId = process.env.GCLOUD_PROJECT ?? (await client.getProjectId());
  return `projects/${projectId}/secrets/${SECRET_ID}`;
}

/** The accounts in the secret's latest version. */
export async function readAccounts(): Promise<StoredAccount[]> {
  const [version] = await client.accessSecretVersion({ name: `${await secretPath()}/versions/latest` });
  const data = version.payload?.data;
  const raw = typeof data === 'string' ? data : data ? Buffer.from(data).toString('utf8') : '';
  return parseStoredAccounts(raw);
}

/**
 * Saves the accounts as a new version, then destroys every older one, so a replaced or
 * removed password is not left readable in the secret's history.
 *
 * Read-modify-write without a lock: two admins saving at the same moment could lose one
 * change. Acceptable for a household with one admin at a time.
 */
export async function writeAccounts(accounts: StoredAccount[]): Promise<void> {
  const parent = await secretPath();
  const [added] = await client.addSecretVersion({
    parent,
    payload: { data: Buffer.from(serializeAccounts(accounts), 'utf8') }
  });
  try {
    const [versions] = await client.listSecretVersions({ parent, filter: 'state:ENABLED OR state:DISABLED' });
    const older = versions.filter((version) => version.name && version.name !== added.name);
    await Promise.all(older.map((version) => client.destroySecretVersion({ name: version.name! })));
  } catch (error) {
    // The change itself is saved; leftovers are destroyed by the next successful change.
    logger.error('Could not destroy older BANK_CREDENTIALS versions', { error: String(error) });
  }
}
