// Pure display rules for the Admin tab's system history. No Firebase or React imports;
// tested in Node.
import type { ScrapeEventDetails, SystemEvent, SystemEventKind } from '../../../functions/src/system/api.js';
import { formatDateTime, formatDuration } from '../format.js';

/** Show a warning when the last successful scrape is older than this. The cron runs every 3 days (sometimes 4). */
export const SCRAPE_WARNING_DAYS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

export type EventFilter = 'all' | SystemEventKind;

/** Filter buttons above the history, in display order, with their labels. */
export const EVENT_FILTERS: { filter: EventFilter; label: string }[] = [
  { filter: 'all', label: 'All' },
  { filter: 'build', label: 'Builds' },
  { filter: 'container_start', label: 'Starts' },
  { filter: 'scrape', label: 'Scrapes' }
];

/** Name shown for each kind of event. */
export const KIND_LABELS: Record<SystemEventKind, string> = {
  build: 'Build',
  container_start: 'Started',
  scrape: 'Scrape'
};

export function filterEvents(events: readonly SystemEvent[], filter: EventFilter): SystemEvent[] {
  return filter === 'all' ? [...events] : events.filter((event) => event.kind === filter);
}

/** The first 7 characters of a commit, as GitHub shows them; "—" when unknown. */
export function shortVersion(version: string | null): string {
  return version ? version.slice(0, 7) : '—';
}

/** One line describing what happened, for the history's Details column. */
export function describeEvent(event: SystemEvent): string {
  switch (event.kind) {
    case 'build': {
      const { status, failedStep, durationMs } = event.details;
      const outcome = event.ok
        ? 'Tests passed, image pushed'
        : `${status}${failedStep ? ` at step "${failedStep}"` : ''}; no image pushed`;
      return `${outcome} · ${formatDuration(durationMs)}`;
    }
    case 'container_start':
      return 'Scraper container started on the NAS';
    case 'scrape':
      return describeScrape(event.details) + (TRIGGER_SUFFIX[event.details.trigger ?? 'http'] ?? '');
  }
}

// Scrapes the NAS cron started (and older events, which have no trigger) get no suffix.
const TRIGGER_SUFFIX: Record<string, string> = { manual: ' · manual', schedule: ' · scheduled' };

function describeScrape({ results, error, durationMs }: ScrapeEventDetails): string {
  if (error) {
    return `Failed: ${error}`;
  }
  const outcomes = Object.entries(results);
  const failures = outcomes.flatMap(([id, result]) => (result.status === 'error' ? [`${id}: ${result.message}`] : []));
  if (failures.length > 0) {
    return failures.join(' · ');
  }
  const accounts = outcomes.reduce((sum, [, r]) => sum + (r.status === 'ok' ? r.accountsUpdated : 0), 0);
  const upserted = outcomes.reduce((sum, [, r]) => sum + (r.status === 'ok' ? r.transactionsUpserted : 0), 0);
  return `${accounts} accounts · ${upserted} new/updated · ${formatDuration(durationMs)}`;
}

/**
 * Warning for the status line when scraping seems to have stopped: no successful scrape
 * within SCRAPE_WARNING_DAYS, or none recorded at all. Undefined when all is well.
 */
export function scrapeWarning(lastSuccessfulScrapeIso: string | null, now: Date): string | undefined {
  if (!lastSuccessfulScrapeIso) {
    return 'No successful scrape recorded yet.';
  }
  const days = Math.floor((now.getTime() - Date.parse(lastSuccessfulScrapeIso)) / DAY_MS);
  return days >= SCRAPE_WARNING_DAYS
    ? `No successful scrape for ${days} days (last: ${formatDateTime(lastSuccessfulScrapeIso)}).`
    : undefined;
}
