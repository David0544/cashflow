import { useState } from 'react';
import {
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
import type { SystemEvent, SystemStatus } from '../../../../functions/src/system/api.js';
import { formatDateTime } from '../../format.js';

interface Props {
  events?: SystemEvent[];
  status?: SystemStatus;
  hasMore: boolean;
  error?: string;
  pending: boolean;
  loadMore: () => void;
}

/**
 * Admin tab's System section: a status line (what runs on the NAS, last successful scrape,
 * warning if scraping stopped) and the history of releases, container starts and scrapes.
 * Data comes from AdminScreen, which also owns the Refresh button.
 */
export function SystemSection({ events, status, hasMore, error, pending, loadMore }: Props) {
  const [filter, setFilter] = useState<EventFilter>('all');
  // Read at each render: every snapshot re-renders, so a release that stops reporting
  // shows as unknown at the latest on the next change or reload.
  const now = new Date();
  const warning = status ? scrapeWarning(status.lastSuccessfulScrapeIso, now) : undefined;

  return (
    <section>
      <h2>System</h2>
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
              {filterEvents(events, filter).map((event) => {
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
                      {describeEvent(event, now)}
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
    </section>
  );
}
