// recordBuild writes Cloud Build results into `system_events`. The dashboard reads the
// collection directly (firestore.rules); the scraper writes its own start and scrape events.
import '../setup.js';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';
import { SYSTEM_EVENTS_COLLECTION } from './api.js';
import { buildEventFromMessage, type CloudBuildMessage } from './logic.js';

const events = () => getFirestore().collection(SYSTEM_EVENTS_COLLECTION);

/**
 * Cloud Build publishes every status change of every build to the `cloud-builds` Pub/Sub
 * topic. This records finished builds, passed or failed, so the Admin tab shows them; a
 * failed build cannot report itself, since its later steps never run. The document id is
 * the build id, so a redelivered message overwrites instead of duplicating.
 */
export const recordBuild = onMessagePublished('cloud-builds', async (event) => {
  const record = buildEventFromMessage(event.data.message.json as CloudBuildMessage);
  if (!record || record.kind !== 'build') {
    return;
  }
  const { buildId, status } = record.details;
  await events().doc(`build-${buildId}`).set(record);
  logger.info('Recorded build', { buildId, status });
});
