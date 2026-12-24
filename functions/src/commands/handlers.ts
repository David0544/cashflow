// Functions that queue commands for the scraper on the NAS: the dashboard's Scrape…, the
// schedule, and "Trust device" with its SMS code (ADR-017). The scraper
// listens to the collection.
import '../setup.js';
import { getFirestore } from 'firebase-admin/firestore';
import * as logger from 'firebase-functions/logger';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { adminCallable } from '../admin-callable.js';
import {
  COMMANDS_COLLECTION,
  type RequestScrapeResponse,
  type RequestTrustResponse,
  type ScrapeCommandDoc,
  type TrustCommandDoc
} from './api.js';
import {
  acceptTrustCode,
  decideScrapeRequest,
  decideTrustRequest,
  newScrapeCommand,
  newTrustCommand,
  parseRequestScrape,
  parseRequestTrust,
  parseSubmitTrustCode
} from './logic.js';

/**
 * Queues a scrape unless one already covers it or (for one account) the data is fresh.
 * Reads and write run in one transaction, so two clicks at once cannot both queue.
 */
async function enqueueScrape(
  request: { accountIds: string[] | null; startDate?: string },
  source: ScrapeCommandDoc['source'],
  requestedBy: string | null
): Promise<RequestScrapeResponse> {
  const { accountIds, startDate } = request;
  // Freshness is answered here only for a single account; the scraper skips fresh ones of a list.
  const single = accountIds?.length === 1 ? accountIds[0] : undefined;
  const db = getFirestore();
  const commands = db.collection(COMMANDS_COLLECTION);
  return db.runTransaction(async (tx) => {
    const active = await tx.get(commands.where('status', 'in', ['pending', 'running']));
    const state = single ? await tx.get(db.collection('scrape_state').doc(single)) : undefined;
    const now = new Date();
    const decision = decideScrapeRequest({
      accountIds,
      startDate,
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
    tx.create(ref, newScrapeCommand({ accountIds, startDate, source, requestedBy, now }));
    return { outcome: 'queued', commandId: ref.id };
  });
}

/**
 * Admin-only: scrape the accounts listed (`accountIds`), or all (none listed), from the
 * last successful scrape or from a chosen `startDate`.
 */
export const requestScrape = adminCallable(async (data, callerUid): Promise<RequestScrapeResponse> => {
  const request = parseRequestScrape(data);
  const response = await enqueueScrape(request, 'manual', callerUid);
  logger.info('Scrape requested', { ...request, callerUid, ...response });
  return response;
});

/**
 * Scheduled scrape of all accounts at 06:00 Israel time: daily on days 1-5 of the month,
 * when the important charges land, then every 3 days (8, 11, …, 29). Replaces the NAS
 * scrape cron. The command waits if the NAS is off and runs once it is back.
 */
export const scheduledScrape = onSchedule({ schedule: '0 6 1-5,8-31/3 * *', timeZone: 'Asia/Jerusalem' }, async () => {
  const response = await enqueueScrape({ accountIds: null }, 'schedule', null);
  logger.info('Scheduled scrape', response);
});

/**
 * Admin-only: asks the NAS to log in to the account's bank and wait for the SMS code, to
 * renew the device trust its scrapes need (ADR-017). One trust per account at a time.
 */
export const requestTrust = adminCallable(async (data, callerUid): Promise<RequestTrustResponse> => {
  const { accountId } = parseRequestTrust(data);
  const db = getFirestore();
  const commands = db.collection(COMMANDS_COLLECTION);
  const response = await db.runTransaction(async (tx): Promise<RequestTrustResponse> => {
    const active = await tx.get(commands.where('status', 'in', ['pending', 'running']));
    const now = new Date();
    const decision = decideTrustRequest({
      accountId,
      active: active.docs.map((doc) => ({
        id: doc.id,
        type: doc.get('type'),
        accountIds: doc.get('accountIds') ?? null,
        status: doc.get('status'),
        expiresAtIso: doc.get('expiresAtIso') ?? null
      })),
      now
    });
    if (decision.outcome !== 'queue') {
      return decision;
    }
    const ref = commands.doc();
    tx.create(ref, newTrustCommand({ accountId, requestedBy: callerUid, now }));
    return { outcome: 'queued', commandId: ref.id };
  });
  logger.info('Device trust requested', { accountId, callerUid, ...response });
  return response;
});

/**
 * Admin-only: hands the SMS code to a trust waiting for it. The scraper clears the code the
 * moment it reads it; the code itself is never logged.
 */
export const submitTrustCode = adminCallable(async (data, callerUid): Promise<void> => {
  const { commandId, code } = parseSubmitTrustCode(data);
  const db = getFirestore();
  const ref = db.collection(COMMANDS_COLLECTION).doc(commandId);
  await db.runTransaction(async (tx) => {
    const doc = await tx.get(ref);
    tx.update(ref, acceptTrustCode(doc.data() as TrustCommandDoc | undefined, code));
  });
  logger.info('Device trust code submitted', { commandId, callerUid });
});
