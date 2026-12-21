// The only module that reads the system history: live Firestore queries, allowed to admins
// by firestore.rules. UI code goes through it.
import { collection, limit, onSnapshot, orderBy, query, where, type Query, type Unsubscribe } from 'firebase/firestore';
import {
  SYSTEM_EVENTS_COLLECTION,
  type SystemEvent,
  type SystemEventDoc,
  type SystemStatus
} from '../../../functions/src/system/api.js';
import { firestore } from '../firebase/app.js';

const events = () => collection(firestore, SYSTEM_EVENTS_COLLECTION);

/**
 * Calls `onChange` with the newest `count` events (newest first) now and on every change,
 * and whether older ones exist. Showing more pages means listening again with a larger
 * count, so the list never has a gap between the live part and older pages.
 */
export function watchSystemEvents(
  count: number,
  onChange: (page: { events: SystemEvent[]; hasMore: boolean }) => void,
  onError: (error: Error) => void
): Unsubscribe {
  // One extra document tells whether there is more.
  const newest = query(events(), orderBy('atIso', 'desc'), limit(count + 1));
  return onSnapshot(
    newest,
    (snapshot) =>
      onChange({
        events: snapshot.docs.slice(0, count).map((doc) => ({ id: doc.id, ...(doc.data() as SystemEventDoc) }) as SystemEvent),
        hasMore: snapshot.docs.length > count
      }),
    onError
  );
}

/** Listens to the newest event matching a query; calls `onChange` with it, or null. */
function watchLatest(
  matching: Query,
  onChange: (event: SystemEventDoc | null) => void,
  onError: (error: Error) => void
): Unsubscribe {
  return onSnapshot(
    query(matching, orderBy('atIso', 'desc'), limit(1)),
    (snapshot) => onChange(snapshot.empty ? null : (snapshot.docs[0].data() as SystemEventDoc)),
    onError
  );
}

/**
 * The status line, live: what runs on the NAS now (latest container start) and when the
 * last successful scrape finished. Each has its own query, so it stays right however
 * many events the list shows. Uses the composite indexes in firestore.indexes.json.
 */
export function watchSystemStatus(onChange: (status: SystemStatus) => void, onError: (error: Error) => void): Unsubscribe {
  let start: SystemEventDoc | null | undefined;
  let scrape: SystemEventDoc | null | undefined;
  const emit = () => {
    if (start !== undefined && scrape !== undefined) {
      onChange({
        running: start ? { imageVersion: start.imageVersion, sinceIso: start.atIso } : null,
        lastSuccessfulScrapeIso: scrape?.atIso ?? null
      });
    }
  };
  const stops = [
    watchLatest(
      query(events(), where('kind', '==', 'container_start')),
      (event) => {
        start = event;
        emit();
      },
      onError
    ),
    watchLatest(
      query(events(), where('kind', '==', 'scrape'), where('ok', '==', true)),
      (event) => {
        scrape = event;
        emit();
      },
      onError
    )
  ];
  return () => stops.forEach((stop) => stop());
}
