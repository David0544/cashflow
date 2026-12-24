// Pure display rules for the System tab's history. No Firebase or React imports;
// tested in Node.
import type { BuildEventDetails, CategorizeEventDetails, ScrapeEventDetails, SystemEvent, SystemEventKind } from '../../../functions/src/system/api.js';
import { formatDateTime, formatDuration, plural } from '../format.js';
import { runParts } from '../transactions/transactions-view.js';

/** Show a warning when the last successful scrape is older than this. The cron runs every 3 days (sometimes 4). */
export const SCRAPE_WARNING_DAYS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * A release still queued or running after this has lost its final status (a notification
 * that never arrived): the pipeline's own timeout in cloudbuild.yaml is 30 minutes.
 */
export const RELEASE_STALE_MS = 30 * 60 * 1000;

// Cloud Build statuses before a build finishes.
const IN_PROGRESS = new Set(['PENDING', 'QUEUED', 'WORKING']);

/** How an event's badge reads: passed, failed, still running, or no final status in time. */
export type EventState = 'ok' | 'failed' | 'running' | 'unknown';

/**
 * A categorization run still running after this was stopped: the functions' own timeout is
 * 540 s (JOB_OPTIONS in functions/src/categorization/handlers.ts).
 */
export const CATEGORIZE_STALE_MS = 10 * 60 * 1000;

/**
 * A scrape still running after this long per account it planned was stopped (the NAS or
 * its container restarted mid-run): one account takes under 2 minutes.
 */
export const SCRAPE_STALE_MS_PER_ACCOUNT = 2 * 60 * 1000;

/** How long a running scrape may take before it counts as stopped. */
function scrapeLimitMs(details: ScrapeEventDetails): number {
  return SCRAPE_STALE_MS_PER_ACCOUNT * Math.max(1, details.plannedAccounts ?? 1);
}

export function eventState(event: SystemEvent, now: Date): EventState {
  const stale = (limitMs: number) => (now.getTime() - Date.parse(event.atIso) > limitMs ? 'unknown' : 'running');
  if (event.kind === 'build' && IN_PROGRESS.has(event.details.status)) {
    return stale(RELEASE_STALE_MS);
  }
  if (event.kind === 'categorize' && event.details.running) {
    return stale(CATEGORIZE_STALE_MS);
  }
  if (event.kind === 'scrape' && event.details.running) {
    return stale(scrapeLimitMs(event.details));
  }
  return event.ok ? 'ok' : 'failed';
}

/** How long a running event has run (or waited, for a queued release): since it was recorded as started. */
function elapsed(event: SystemEvent, now: Date): string {
  return formatDuration(Math.max(0, now.getTime() - Date.parse(event.atIso)));
}

/** Whether any event is still running: the System tab then updates its times every second. */
export function anyRunning(events: readonly SystemEvent[], now: Date): boolean {
  return events.some((event) => eventState(event, now) === 'running');
}

/** Badge style (a class in styles.css) and mark for each state. */
export const STATE_BADGES: Record<EventState, { className: string; mark: string }> = {
  ok: { className: 'active', mark: '✓' },
  failed: { className: 'disabled', mark: '✗' },
  running: { className: 'invited', mark: '↻' },
  unknown: { className: '', mark: '?' }
};

export type EventFilter = 'all' | SystemEventKind;

/** Filter buttons above the history, in display order, with their labels. */
export const EVENT_FILTERS: { filter: EventFilter; label: string }[] = [
  { filter: 'all', label: 'All' },
  { filter: 'build', label: 'Releases' },
  { filter: 'container_start', label: 'Scraper' },
  { filter: 'scrape', label: 'Scrapes' },
  { filter: 'categorize', label: 'Categorize' }
];

/** Name shown for each kind of event. A `build` is a release: tests, image and deploy (ADR-014). */
export const KIND_LABELS: Record<SystemEventKind, string> = {
  build: 'Release',
  container_start: 'Scraper',
  scrape: 'Scrape',
  categorize: 'Categorize'
};

// States that count as errors: failed, and releases that never reported a result.
const ERROR_STATES = new Set<EventState>(['failed', 'unknown']);

/** Events of one kind (or all), and with `errorsOnly` only those that failed. */
export function filterEvents(events: readonly SystemEvent[], filter: EventFilter, errorsOnly = false, now = new Date()): SystemEvent[] {
  return events.filter(
    (event) => (filter === 'all' || event.kind === filter) && (!errorsOnly || ERROR_STATES.has(eventState(event, now)))
  );
}

/** The first 7 characters of a commit, as GitHub shows them; "—" when unknown. */
export function shortVersion(version: string | null): string {
  return version ? version.slice(0, 7) : '—';
}

/**
 * One line describing what happened, for the history's Details column. `history` is the
 * loaded list, newest first, unfiltered: a scraper start is told apart as an update or a
 * restart by the start before it.
 */
export function describeEvent(event: SystemEvent, now: Date, history: readonly SystemEvent[] = []): string {
  switch (event.kind) {
    case 'build':
      switch (eventState(event, now)) {
        case 'running':
          return `${event.details.status === 'WORKING' ? 'Running…' : 'Queued…'} ${elapsed(event, now)}`;
        case 'unknown':
          return `Still ${event.details.status.toLowerCase()} after ${RELEASE_STALE_MS / 60_000} minutes; no result received, see the log`;
        default:
          return describeRelease(event.ok, event.details);
      }
    case 'container_start':
      return describeStart(event, history);
    case 'scrape': {
      const state = eventState(event, now);
      const text =
        state === 'running'
          ? `Running… ${elapsed(event, now)}`
          : state === 'unknown'
            ? `No result after ${scrapeLimitMs(event.details) / 60_000} minutes: the scraper stopped mid-run, see the NAS logs`
            : describeScrape(event.details);
      return text + (TRIGGER_SUFFIX[event.details.trigger ?? 'http'] ?? '') + outdatedSuffix(event.details);
    }
    case 'categorize': {
      const state = eventState(event, now);
      const text =
        state === 'running'
          ? `Running… ${elapsed(event, now)}`
          : state === 'unknown'
            ? `No result after ${CATEGORIZE_STALE_MS / 60_000} minutes: stopped at the function time limit, see the function logs`
            : describeCategorize(event.ok, event.details);
      return `${text} · ${event.details.trigger === 'manual' ? 'manual' : 'after scrape'}`;
    }
  }
}

/**
 * e.g. "40 checked: 25 from the name map, 15 by gemini (12 new names) · 4 need a category ·
 * 38 changed · 3 names failed: Timed out after 90s · 1m 52s".
 */
function describeCategorize(ok: boolean, details: CategorizeEventDetails): string {
  const { considered, failedNames, error, durationMs } = details;
  if (!ok && failedNames === 0) {
    // No name failed, so the run itself did.
    return `Failed: ${error ?? 'unknown error'} · ${formatDuration(durationMs)}`;
  }
  const [sources, ...rest] = runParts(details);
  const parts = [`${considered} checked: ${sources}`, ...rest];
  if (failedNames > 0) {
    parts.push(`${plural(failedNames, 'name')} failed${error ? `: ${error}` : ''}`);
  }
  parts.push(formatDuration(durationMs));
  return parts.join(' · ');
}

// What each pipeline step did (cloudbuild.yaml): when it passed, and when it failed.
const STEP_TEXT: Record<string, [passed: string, failed: string]> = {
  test: ['tests passed', 'tests failed'],
  build: ['image built', 'image build failed'],
  deploy: ['deployed to Firebase', 'Firebase deploy failed']
};

// A step that never ran, because an earlier one failed or the build was stopped.
const NOT_RUN = new Set(['QUEUED', 'CANCELLED', 'STATUS_UNKNOWN']);

/** e.g. "Tests passed · image built · deployed to Firebase · image pushed · 9m 12s". */
function describeRelease(ok: boolean, { status, failedStep, durationMs, steps, error }: BuildEventDetails): string {
  if (!steps) {
    // Recorded before steps were kept (and before the pipeline deployed).
    const outcome = ok ? 'Tests passed, image pushed' : `${status}${failedStep ? ` at step "${failedStep}"` : ''}; no image pushed`;
    return `${outcome} · ${formatDuration(durationMs)}`;
  }
  const parts = steps.flatMap(({ id, status: stepStatus }) => {
    const [passed, failed] = STEP_TEXT[id] ?? [`${id} passed`, `${id} failed`];
    if (stepStatus === 'SUCCESS') {
      return [passed];
    }
    return NOT_RUN.has(stepStatus) ? [] : [stepStatus === 'TIMEOUT' ? `${failed} (timed out)` : failed];
  });
  if (!ok && parts.length === steps.filter((step) => step.status === 'SUCCESS').length) {
    // No step failed: the build as a whole was cancelled or timed out.
    parts.push(status.toLowerCase().replace(/_/g, ' '));
  }
  parts.push(ok ? 'image pushed' : 'image not pushed');
  if (error) {
    parts.push(error);
  }
  parts.push(formatDuration(durationMs));
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A start of the scraper container on the NAS: a new version (the daily update) or the same one again (a restart). */
function describeStart(event: SystemEvent, history: readonly SystemEvent[]): string {
  const index = history.findIndex((other) => other.id === event.id);
  const previous = index < 0 ? undefined : history.slice(index + 1).find((other) => other.kind === 'container_start');
  if (!previous || !event.imageVersion || !previous.imageVersion) {
    return 'Started on the NAS';
  }
  return event.imageVersion === previous.imageVersion
    ? 'Restarted, same version'
    : `Updated (was ${shortVersion(previous.imageVersion)})`;
}

// Scrapes the NAS cron started (and older events, which have no trigger) get no suffix.
const TRIGGER_SUFFIX: Record<string, string> = { manual: ' · manual', schedule: ' · scheduled' };

function describeScrape({ results, error, durationMs, skipped = [] }: ScrapeEventDetails): string {
  if (error) {
    return `Failed: ${error}`;
  }
  const outcomes = Object.entries(results);
  const upToDate = skipped.length > 0 ? [`${skipped.join(', ')} already up to date`] : [];
  if (outcomes.length === 0 && upToDate.length > 0) {
    return upToDate[0];
  }
  const failures = outcomes.flatMap(([id, result]) => (result.status === 'error' ? [`${id}: ${result.message}`] : []));
  if (failures.length > 0) {
    return [...failures, ...upToDate].join(' · ');
  }
  const accounts = outcomes.reduce((sum, [, r]) => sum + (r.status === 'ok' ? r.accountsUpdated : 0), 0);
  const upserted = outcomes.reduce((sum, [, r]) => sum + (r.status === 'ok' ? r.transactionsUpserted : 0), 0);
  return [`${accounts} accounts`, `${upserted} new/updated`, ...scrapedFrom(results), ...upToDate, formatDuration(durationMs)].join(' · ');
}

/**
 * The warning on a scrape the NAS ran with an older scraper image than the newest release
 * ships (ADR-021), naming that release; empty when it was up to date.
 */
function outdatedSuffix({ newerImage }: ScrapeEventDetails): string {
  return newerImage ? ` · ⚠ NAS out of date: release ${newerImage.slice(0, 7)} has a newer scraper, run nas-update.sh` : '';
}

/**
 * The day each account was scraped from, e.g. "from 01/07/2026", once when all share it
 * (a chosen start date), else per account (each from its own last scrape). Empty when no
 * result has one.
 */
function scrapedFrom(results: ScrapeEventDetails['results']): string[] {
  const days = Object.entries(results).flatMap(([id, result]) =>
    result.status === 'ok' && result.startDate ? [{ id, day: formatDateTime(result.startDate).split(',')[0] }] : []
  );
  if (days.length === 0) {
    return [];
  }
  if (days.every(({ day }) => day === days[0].day)) {
    return [`from ${days[0].day}`];
  }
  return [`from ${days.map(({ id, day }) => `${day} (${id})`).join(', ')}`];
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
