import { useEffect, useState } from 'react';
import {
  anyRunning,
  describeEvent,
  EVENT_FILTERS,
  eventState,
  filterEvents,
  scrapeWarning,
  shortVersion,
  STATE_BADGES,
  type EventFilter
} from '../../admin/system-view.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { formatDateTime } from '../../format.js';
import { DateTime } from '../DateTime.js';
import { useT } from '../../i18n/LanguageProvider.js';

/**
 * System tab (admins only): a status line (what runs on the NAS, last successful scrape,
 * warning if scraping stopped) and the history of releases, container starts and scrapes,
 * all live.
 */
export function SystemScreen() {
  const t = useT();
  const m = t.system;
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
  const warning = status ? scrapeWarning(status.lastSuccessfulScrapeIso, now, m) : undefined;

  return (
    <main className="page wide">
      <h1>{m.title}</h1>
      {status && (
        <p className="muted">
          {status.running
            ? m.running(shortVersion(status.running.imageVersion), formatDateTime(status.running.sinceIso))
            : m.noStart}
          {' · '}
          {m.lastSuccess(formatDateTime(status.lastSuccessfulScrapeIso))}
        </p>
      )}
      {warning && <p className="warning">{warning}</p>}
      {error && <p className="error">{error}</p>}

      <div className="filters">
        {EVENT_FILTERS.map((value) => (
          <button key={value} className={value === filter ? 'tab active' : 'tab'} onClick={() => setFilter(value)}>
            {m.filters[value]}
          </button>
        ))}
        <label className="check">
          <input type="checkbox" checked={errorsOnly} onChange={(event) => setErrorsOnly(event.target.checked)} />
          {m.errorsOnly}
        </label>
      </div>

      {events && (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{m.when}</th>
                <th>{m.event}</th>
                <th>{m.version}</th>
                <th>{m.details}</th>
              </tr>
            </thead>
            <tbody>
              {filterEvents(events, filter, errorsOnly, now).map((event) => {
                const state = eventState(event, now);
                const badge = STATE_BADGES[state];
                return (
                  <tr key={event.id}>
                    <td>
                      <DateTime iso={event.atIso} />
                    </td>
                    <td>
                      <span className={`badge ${badge.className}`}>
                        {m.kinds[event.kind]}{' '}
                        <span className={state === 'running' ? 'spin' : undefined}>{badge.mark}</span>
                      </span>
                    </td>
                    <td>{shortVersion(event.imageVersion)}</td>
                    <td>
                      {describeEvent(event, now, events, t)}
                      {event.kind === 'build' && event.details.logUrl && (
                        <>
                          {' · '}
                          <a href={event.details.logUrl} target="_blank" rel="noreferrer">
                            {m.log}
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
          {m.loadOlder}
        </button>
      )}
    </main>
  );
}
