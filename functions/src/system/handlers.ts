// System history functions: recordBuild writes Cloud Build results into `system_events`,
// and listSystemEvents serves the history to the dashboard's Admin tab.
import '../setup.js';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onMessagePublished } from 'firebase-functions/v2/pubsub';
import { adminCallable } from '../admin-callable.js';
import type { ListSystemEventsResponse, SystemEvent, SystemEventDoc, SystemStatus } from './api.js';
import { buildEventFromMessage, PAGE_SIZE, parseListRequest, type CloudBuildMessage } from './logic.js';

const events = () => getFirestore().collection('system_events');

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

/** Reads the newest event matching a query, or null. */
async function latest(query: FirebaseFirestore.Query): Promise<SystemEventDoc | null> {
  const snapshot = await query.orderBy('atIso', 'desc').limit(1).get();
  return snapshot.empty ? null : (snapshot.docs[0].data() as SystemEventDoc);
}

/**
 * Returns one page of the history, newest first, plus the status line: what runs on the
 * NAS now and when the last successful scrape finished (both found by their own queries,
 * so they stay right however far back the page is).
 */
export const listSystemEvents = adminCallable(async (data): Promise<ListSystemEventsResponse> => {
  const { before } = parseListRequest(data);
  let page = events().orderBy('atIso', 'desc');
  if (before) {
    page = page.where('atIso', '<', before);
  }
  // One extra document tells whether there is another page.
  const [snapshot, start, scrape] = await Promise.all([
    page.limit(PAGE_SIZE + 1).get(),
    latest(events().where('kind', '==', 'container_start')),
    latest(events().where('kind', '==', 'scrape').where('ok', '==', true))
  ]);

  const docs = snapshot.docs.slice(0, PAGE_SIZE);
  const status: SystemStatus = {
    running: start ? { imageVersion: start.imageVersion, sinceIso: start.atIso } : null,
    lastSuccessfulScrapeIso: scrape?.atIso ?? null
  };
  return {
    events: docs.map((doc) => ({ id: doc.id, ...(doc.data() as SystemEventDoc) }) as SystemEvent),
    hasMore: snapshot.docs.length > PAGE_SIZE,
    status
  };
});
