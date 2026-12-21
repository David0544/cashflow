// The only module that touches scrape commands: reads them live from Firestore (allowed to
// admins by firestore.rules) and asks for new ones through the requestScrape function.
import { collection, limit, onSnapshot, orderBy, query, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  COMMAND_FUNCTIONS,
  COMMANDS_COLLECTION,
  type RequestScrapeRequest,
  type RequestScrapeResponse,
  type ScrapeCommand,
  type ScrapeCommandDoc
} from '../../../functions/src/commands/api.js';
import { firestore, functions } from '../firebase/app.js';

// Enough to cover what is waiting or running plus the latest results; older ones are history.
const RECENT_COMMANDS = 20;

/** Calls `onChange` with the newest commands (newest first) now and on every change. */
export function watchRecentCommands(
  onChange: (commands: ScrapeCommand[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const recent = query(collection(firestore, COMMANDS_COLLECTION), orderBy('requestedAtIso', 'desc'), limit(RECENT_COMMANDS));
  return onSnapshot(
    recent,
    (snapshot) => onChange(snapshot.docs.map((doc) => ({ id: doc.id, ...(doc.data() as ScrapeCommandDoc) }))),
    onError
  );
}

/** Asks the NAS to scrape one account, or all accounts without `accountId`. */
export async function requestScrape(request: RequestScrapeRequest): Promise<RequestScrapeResponse> {
  const result = await httpsCallable<RequestScrapeRequest, RequestScrapeResponse>(
    functions,
    COMMAND_FUNCTIONS.requestScrape
  )(request);
  return result.data;
}
