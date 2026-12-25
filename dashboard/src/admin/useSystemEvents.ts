import { useEffect, useState } from 'react';
import { PAGE_SIZE, type SystemEvent, type SystemStatus } from '../../../functions/src/system/api.js';
import { watchSystemEvents, watchSystemStatus } from './system-service.js';
import { describeListenError } from './users-view.js';
import { useT } from '../i18n/LanguageProvider.js';

/**
 * History and status line for the System tab, live: new builds, starts and scrapes appear
 * without a refresh. `loadMore` shows one more page of older events. The Settings tab reads
 * the history too, for each account's last scrape.
 */
export function useSystemEvents() {
  const errors = useT().errors;
  const [pages, setPages] = useState(1);
  const [events, setEvents] = useState<SystemEvent[]>();
  const [status, setStatus] = useState<SystemStatus>();
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string>();
  // True until the list for the current page count first arrives; disables Load older.
  const [pending, setPending] = useState(true);

  useEffect(
    () =>
      watchSystemEvents(
        pages * PAGE_SIZE,
        (page) => {
          setEvents(page.events);
          setHasMore(page.hasMore);
          setPending(false);
          setError(undefined);
        },
        (failure) => {
          console.error('System history listener failed:', failure);
          setError(describeListenError('systemHistory', failure, errors));
          setPending(false);
        }
      ),
    [pages]
  );

  useEffect(
    () =>
      watchSystemStatus(setStatus, (failure) => {
        console.error('System status listener failed:', failure);
        setError(describeListenError('systemStatus', failure, errors));
      }),
    []
  );

  return {
    events,
    status,
    hasMore,
    error,
    pending,
    loadMore: () => {
      setPending(true);
      setPages((count) => count + 1);
    }
  };
}
