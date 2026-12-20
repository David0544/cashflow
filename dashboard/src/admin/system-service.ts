// The only module that calls the system history function; UI code goes through it.
import { httpsCallable } from 'firebase/functions';
import {
  SYSTEM_FUNCTIONS,
  type ListSystemEventsRequest,
  type ListSystemEventsResponse
} from '../../../functions/src/system/api.js';
import { functions } from '../firebase/app.js';

/** One page of the history (newest first, older than `before` if given) plus the status line. */
export async function fetchSystemEvents(request: ListSystemEventsRequest = {}): Promise<ListSystemEventsResponse> {
  const call = httpsCallable<ListSystemEventsRequest, ListSystemEventsResponse>(functions, SYSTEM_FUNCTIONS.list);
  return (await call(request)).data;
}
