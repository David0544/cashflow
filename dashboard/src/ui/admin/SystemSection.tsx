import { useState } from 'react';
import {
  describeEvent,
  EVENT_FILTERS,
  filterEvents,
  KIND_LABELS,
  scrapeWarning,
  shortVersion,
  type EventFilter
} from '../../admin/system-view.js';
import { useSystemEvents } from '../../admin/useSystemEvents.js';
import { formatDateTime } from '../../format.js';

/**
 * Admin tab's System section: a status line (what runs on the NAS, last successful scrape,
 * warning if scraping stopped) and the history of builds, container starts and scrapes.
 */
export function SystemSection() {
  const { events, status, hasMore, error, pending, refresh, loadMore } = useSystemEvents();
  const [filter, setFilter] = useState<EventFilter>('all');
  const warning = status ? scrapeWarning(status.lastSuccessfulScrapeIso, new Date()) : undefined;

  return (
    <section>
      <div className="section-header">
        <h2>System</h2>
        <button disabled={pending} onClick={refresh}>
          Refresh
        </button>
      </div>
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
      </div>

      {events && (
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
            {filterEvents(events, filter).map((event) => (
              <tr key={event.id}>
                <td>{formatDateTime(event.atIso)}</td>
                <td>
                  <span className={`badge ${event.ok ? 'active' : 'disabled'}`}>
                    {KIND_LABELS[event.kind]} {event.ok ? '✓' : '✗'}
                  </span>
                </td>
                <td>{shortVersion(event.imageVersion)}</td>
                <td>
                  {describeEvent(event)}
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
            ))}
          </tbody>
        </table>
      )}
      {hasMore && (
        <button disabled={pending} onClick={loadMore}>
          Load older
        </button>
      )}
    </section>
  );
}
