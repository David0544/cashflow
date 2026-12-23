// recordBuild writes Cloud Build results into `system_events`. The dashboard reads the
// collection directly (firestore.rules); the scraper writes its own start and scrape events.
import '../setup.js';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';
import { SYSTEM_EVENTS_COLLECTION, type SystemEventDoc } from './api.js';
import { buildEventFromMessage, shouldReplaceBuild, type CloudBuildMessage } from './logic.js';

const events = () => getFirestore().collection(SYSTEM_EVENTS_COLLECTION);

/**
 * Cloud Build publishes every status change of every build to the `cloud-builds` Pub/Sub
 * topic. This records each release while queued, running and once finished, passed or
 * failed, so the Admin tab follows it live; a failed build cannot report itself, since its
 * later steps never run. The document id is the build id, so each status overwrites the
 * last; the transaction keeps a late, out-of-order message from undoing a newer one.
 */
export const recordBuild = onMessagePublished('cloud-builds', async (event) => {
  const record = buildEventFromMessage(event.data.message.json as CloudBuildMessage);
  if (!record || record.kind !== 'build') {
    return;
  }
  const { buildId, status } = record.details;
  const doc = events().doc(`build-${buildId}`);
  const written = await getFirestore().runTransaction(async (tx) => {
    const stored = (await tx.get(doc)).data() as SystemEventDoc | undefined;
    const storedStatus = stored?.kind === 'build' ? stored.details.status : undefined;
    if (!shouldReplaceBuild(storedStatus, status)) {
      return false;
    }
    tx.set(doc, record);
    return true;
  });
  logger.info(written ? 'Recorded build' : 'Skipped an out-of-order build status', { buildId, status });
});
