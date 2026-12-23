import { useEffect, useState } from 'react';
import {
  anyRunning,
  describeEvent,
  EVENT_FILTERS,
  eventState,
  filterEvents,
  KIND_LABELS,
  scrapeWarning,
  shortVersion,
  STATE_BADGES,
  type EventFilter
} from '../../admin/system-view.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { formatDateTime } from '../../format.js';

/**
 * System tab (admins only): a status line (what runs on the NAS, last successful scrape,
 * warning if scraping stopped) and the history of releases, container starts and scrapes,
 * all live.
 */
export function SystemScreen() {
  const { events, status, hasMore, error, pending, loadMore } = useSystemEvents();
  const [filter, setFilter] = useState<EventFilter>('all');
  const [errorsOnly, setErrorsOnly] = useState(false);
  // Every snapshot re-renders; while something runs, a tick each second also moves its
  // running time on, and turns it to unknown once it passes its limit.
  const [now, setNow] = useState(() => new Date());
  const ticking = anyRunning(events ?? [], now);
  useEffect(() => {
    setNow(new Date());
    if (!ticking) {
      return undefined;
    }
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [ticking, events]);
  const warning = status ? scrapeWarning(status.lastSuccessfulScrapeIso, now) : undefined;

  return (
    <main className="page wide">
      <h1>System</h1>
      {status && (
        <p className="muted">
          {status.running
            ? `Scraper ${shortVersion(status.running.imageVersion)} running since ${formatDateTime(status.running.sinceIso)}`
            : 'No scraper start recorded yet'}
          {' · '}
          Last successful scrape: {formatDateTime(status.lastSuccessfulScrapeIso)}
        </p>
      )}
      {warning && <p className="warning">{warning}</p>}
      {error && <p className="error">{error}</p>}

      <div className="filters">
        {EVENT_FILTERS.map(({ filter: value, label }) => (
          <button key={value} className={value === filter ? 'tab active' : 'tab'} onClick={() => setFilter(value)}>
            {label}
          </button>
        ))}
        <label className="check">
          <input type="checkbox" checked={errorsOnly} onChange={(event) => setErrorsOnly(event.target.checked)} />
          Errors only
        </label>
      </div>

      {events && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Event</th>
                <th>Version</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {filterEvents(events, filter, errorsOnly, now).map((event) => {
                const state = eventState(event, now);
                const badge = STATE_BADGES[state];
                return (
                  <tr key={event.id}>
                    <td>{formatDateTime(event.atIso)}</td>
                    <td>
                      <span className={`badge ${badge.className}`}>
                        {KIND_LABELS[event.kind]}{' '}
                        <span className={state === 'running' ? 'spin' : undefined}>{badge.mark}</span>
                      </span>
                    </td>
                    <td>{shortVersion(event.imageVersion)}</td>
                    <td>
                      {describeEvent(event, now, events)}
                      {event.kind === 'build' && event.details.logUrl && (
                        <>
                          {' · '}
                          <a href={event.details.logUrl} target="_blank" rel="noreferrer">
                            log
                          </a>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {hasMore && (
        <button disabled={pending} onClick={loadMore}>
          Load older
        </button>
      )}
    </main>
  );
}
