// Functions that queue scrape commands for the scraper on the NAS: the dashboard's
// "Scrape now" / "Scrape all" and the schedule. The scraper listens to the collection.
import '../setup.js';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { adminCallable } from '../admin-callable.js';
import { COMMANDS_COLLECTION, type RequestScrapeResponse, type ScrapeCommandDoc } from './api.js';
import { decideScrapeRequest, newScrapeCommand, parseRequestScrape } from './logic.js';

/**
 * Queues a scrape unless one already covers it or (for one account) the data is fresh.
 * Reads and write run in one transaction, so two clicks at once cannot both queue.
 */
async function enqueueScrape(
  accountId: string | null,
  source: ScrapeCommandDoc['source'],
  requestedBy: string | null
): Promise<RequestScrapeResponse> {
  const db = getFirestore();
  const commands = db.collection(COMMANDS_COLLECTION);
  return db.runTransaction(async (tx) => {
    const active = await tx.get(commands.where('status', 'in', ['pending', 'running']));
    const state = accountId ? await tx.get(db.collection('scrape_state').doc(accountId)) : undefined;
    const now = new Date();
    const decision = decideScrapeRequest({
      accountId,
      active: active.docs.map((doc) => ({
        id: doc.id,
        accountIds: doc.get('accountIds') ?? null,
        status: doc.get('status'),
        expiresAtIso: doc.get('expiresAtIso') ?? null
      })),
      lastSuccessAtIso: state?.get('lastSuccessAtIso') ?? undefined,
      now
    });
    if (decision.outcome !== 'queue') {
      return decision;
    }
    const ref = commands.doc();
    tx.create(ref, newScrapeCommand({ accountId, source, requestedBy, now }));
    return { outcome: 'queued', commandId: ref.id };
  });
}

/** Admin-only: scrape one account now (`accountId`), or all accounts (no `accountId`). */
export const requestScrape = adminCallable(async (data, callerUid): Promise<RequestScrapeResponse> => {
  const { accountId } = parseRequestScrape(data);
  const response = await enqueueScrape(accountId, 'manual', callerUid);
  logger.info('Scrape requested', { accountId, callerUid, ...response });
  return response;
});

/**
 * Scheduled scrape of all accounts at 06:00 Israel time: daily on days 1-5 of the month,
 * when the important charges land, then every 3 days (8, 11, …, 29). Replaces the NAS
 * scrape cron. The command waits if the NAS is off and runs once it is back.
 */
export const scheduledScrape = onSchedule({ schedule: '0 6 1-5,8-31/3 * *', timeZone: 'Asia/Jerusalem' }, async () => {
  const response = await enqueueScrape(null, 'schedule', null);
  logger.info('Scheduled scrape', response);
});
