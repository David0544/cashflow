import { useCallback, useEffect, useState } from 'react';
import type { SystemEvent, SystemStatus } from '../../../functions/src/system/api.js';
import { fetchSystemEvents } from './system-service.js';
import { describeCallError } from './users-view.js';

/**
 * History and status line for the Admin tab's System section. `refresh` reloads the
 * newest page; `loadMore` appends the next older page.
 */
export function useSystemEvents() {
  const [events, setEvents] = useState<SystemEvent[]>();
  const [status, setStatus] = useState<SystemStatus>();
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string>();
  // True while a request runs; the screen disables its buttons meanwhile.
  const [pending, setPending] = useState(false);

  // `older` is the list shown so far when loading the next page; undefined loads afresh.
  const load = useCallback(async (older?: SystemEvent[]) => {
    setPending(true);
    setError(undefined);
    try {
      const before = older?.at(-1)?.atIso;
      const page = await fetchSystemEvents(before ? { before } : {});
      setEvents([...(older ?? []), ...page.events]);
      setStatus(page.status);
      setHasMore(page.hasMore);
    } catch (caught) {
      setError(describeCallError(caught));
    } finally {
      setPending(false);
    }
  }, []);

  // Load the newest page once when the section opens.
  useEffect(() => {
    void load();
  }, [load]);

  return {
    events,
    status,
    hasMore,
    error,
    pending,
    refresh: () => load(),
    loadMore: () => load(events)
  };
}
