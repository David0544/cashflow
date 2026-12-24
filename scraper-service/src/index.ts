import type { FirestoreSystemEventDoc, ScrapeTrigger } from '@finance-lab/shared';
import express from 'express';
import { createCommandRunner } from './command-runner.js';
import { createExclusive } from './exclusive.js';
import {
  claimCommand,
  getLastSuccessAtIso,
  getLatestRelease,
  newSystemEventId,
  persistScrapedAccounts,
  recordScrapeSuccess,
  recordSystemEvent,
  requeueInterruptedCommands,
  updateCommand,
  waitForTrustCode,
  watchPendingCommands
} from './firestore.js';
import { saveDeviceTrust, trustFilePath } from './device-trust.js';
import { loginWithSmsCode } from './sms-login.js';
import { CODE_WAIT_MINUTES, runTrust } from './trust-command.js';
import { TRUST_SITES } from './trust-sites.js';
import { runScrape, type RunScrapeOutcome, type ScrapeSelection } from './run-scrape.js';
import { readScrapeWindowConfig } from './scrape-window.js';
import { scrapeAccount } from './scraper.js';
import { loadAccountConfigs } from './secrets.js';
import {
  containerStartEvent,
  newerImageThan,
  readImageFingerprint,
  readImageVersion,
  scrapeEvent,
  scrapeStartEvent
} from './system-events.js';

// Read at startup so a bad value stops the deploy instead of failing every run.
const scrapeWindow = readScrapeWindowConfig(process.env);
const imageVersion = readImageVersion(process.env);
const imageFingerprint = readImageFingerprint(process.env);

/**
 * The newest release's commit when this image is older (ADR-021), for the scrape's event.
 * Never fails a scrape: if the history cannot be read, the event simply has no warning.
 */
async function checkImage(): Promise<string | undefined> {
  try {
    return newerImageThan(imageFingerprint, await getLatestRelease());
  } catch (err: unknown) {
    console.error('Could not check the image version:', err instanceof Error ? err.message : String(err));
    return undefined;
  }
}

// The history is for the dashboard only: a failed write is logged and never fails a scrape.
async function recordEventSafely(event: FirestoreSystemEventDoc, id?: string): Promise<void> {
  try {
    await recordSystemEvent(event, id);
  } catch (err: unknown) {
    console.error('Could not record system event:', err instanceof Error ? err.message : String(err));
  }
}

// One scrape at a time, whether the cron's HTTP call or a command started it.
const exclusive = createExclusive();

/**
 * Runs a scrape under the lock and records it in the history: as running from the first
 * account it scrapes, then its outcome in the same entry. A run that skipped every account
 * as fresh is recorded too, so the history shows that the request was handled.
 */
function scrapeAndRecord(selection: ScrapeSelection, trigger: ScrapeTrigger): Promise<RunScrapeOutcome> {
  return exclusive(async () => {
    const startedAt = new Date();
    const eventId = newSystemEventId();
    const newerImage = await checkImage();
    try {
      const outcome = await runScrape(
        {
          loadAccountConfigs,
          getLastSuccessAtIso,
          scrapeAccount,
          persistScrapedAccounts,
          recordScrapeSuccess,
          scrapeWindow,
          now: () => new Date(),
          onScrapeStart: (plannedAccounts) =>
            recordEventSafely(scrapeStartEvent({ imageVersion, startedAt, plannedAccounts, trigger }), eventId)
        },
        selection
      );
      if (Object.keys(outcome.results).length > 0 || outcome.skipped.length > 0) {
        await recordEventSafely(
          scrapeEvent({
            imageVersion,
            startedAt,
            finishedAt: new Date(),
            results: outcome.results,
            skipped: outcome.skipped,
            trigger,
            newerImage
          }),
          eventId
        );
      }
      return outcome;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      await recordEventSafely(scrapeEvent({ imageVersion, startedAt, finishedAt: new Date(), error: message, trigger, newerImage }), eventId);
      throw err;
    }
  });
}

const app = express();

// For nas-update.sh, which swaps the container only when this says false (ADR-021): a
// restart mid-trust would fail it, and one mid-scrape would redo the scrape.
app.get('/busy', (_req, res) => {
  res.json({ busy: exclusive.busy() });
});

// The NAS cron's entry point, kept while scheduled scrapes move to commands. No request
// parameters: each account's range comes from its own last successful run.
app.post('/run-scrape', async (_req, res) => {
  try {
    const { results } = await scrapeAndRecord({}, 'http');
    res.status(200).json({ results });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error('Scraper endpoint error:', message);
    res.status(500).json({ error: message });
  }
});

/**
 * Renews an account's device trust with the SMS code the admin types in the dashboard
 * (ADR-017). Under the scrape lock, so the bank never sees a scrape log in meanwhile.
 */
function trustDevice(commandId: string, accountId: string): Promise<void> {
  return exclusive(() =>
    runTrust(accountId, {
      loadAccountConfigs,
      sites: TRUST_SITES,
      login: (site, credentials, askCode) =>
        loginWithSmsCode(site, credentials, askCode, (message) => console.log(`Trust ${accountId}: ${message}`)),
      saveTrust: async (companyId, trust) => {
        const path = trustFilePath(companyId, process.env.DEVICE_TRUST_DIR);
        if (!path) {
          throw new Error('DEVICE_TRUST_DIR is not set');
        }
        await saveDeviceTrust(path, trust);
      },
      setStep: (step, codeRefused) => updateCommand(commandId, { step, codeRefused }),
      waitForCode: () => waitForTrustCode(commandId, CODE_WAIT_MINUTES * 60_000)
    })
  );
}

const commandRunner = createCommandRunner({
  claim: (id) => claimCommand(id, new Date()),
  update: updateCommand,
  scrape: scrapeAndRecord,
  trust: trustDevice,
  now: () => new Date()
});

/**
 * Picks up commands from Firestore. Commands a previous container left running are run
 * again first. If the listener stops for good, the process exits so Docker's restart
 * policy (`unless-stopped`) starts a fresh container that listens again.
 */
async function listenForCommands(): Promise<void> {
  const requeued = await requeueInterruptedCommands(new Date());
  if (requeued > 0) {
    console.log(`Requeued ${requeued} interrupted command(s)`);
  }
  watchPendingCommands(
    (ids) => commandRunner.enqueue(ids),
    (err) => {
      console.error('Command listener stopped:', err.message);
      process.exit(1);
    }
  );
  console.log('Listening for commands');
}

const port = Number(process.env.PORT) || 8080;
app.listen(port, () => {
  // nas-update.sh waits for this exact line to decide the new container started.
  console.log(`Scraper service listening on port ${port}`);
  void recordEventSafely(containerStartEvent(imageVersion, new Date()));
  listenForCommands().catch((err: unknown) => {
    console.error('Could not start the command listener:', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
});
