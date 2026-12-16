import { SecretManagerServiceClient } from '@google-cloud/secret-manager';
import { AccountScraperConfig, parseAccountConfigs } from './config.js';

export type { AccountScraperConfig } from './config.js';

const secretClient = new SecretManagerServiceClient();

// Cloud Run does not set GOOGLE_CLOUD_PROJECT; the client falls back to the metadata
// server there, while the env var still lets local runs target a specific project.
async function resolveProjectId(): Promise<string> {
  return (
    process.env.GOOGLE_CLOUD_PROJECT ||
    process.env.GCLOUD_PROJECT ||
    (await secretClient.getProjectId())
  );
}

export async function loadAccountConfigs(
  secretId = 'BANK_CREDENTIALS'
): Promise<AccountScraperConfig[]> {
  const projectId = await resolveProjectId();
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

  return parseAccountConfigs(raw, `Secret ${secretId}`);
}
