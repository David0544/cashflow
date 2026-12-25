// Pure display rules for the System tab's history. No Firebase or React imports;
// tested in Node.
import type { BuildEventDetails, CategorizeEventDetails, ScrapeEventDetails, SystemEvent, SystemEventKind } from '../../../functions/src/system/api.js';
import { formatDateTime, formatDuration } from '../format.js';
import { en, type Messages } from '../i18n/en.js';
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

/**
 * Filter buttons above the history, in display order; their names are in the messages
 * (`system.filters`), and each kind's in `system.kinds`. A `build` is a release: tests,
 * image and deploy (ADR-014).
 */
export const EVENT_FILTERS: EventFilter[] = ['all', 'build', 'container_start', 'scrape', 'categorize'];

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
export function describeEvent(event: SystemEvent, now: Date, history: readonly SystemEvent[] = [], t: Messages = en): string {
  const m = t.system;
  switch (event.kind) {
    case 'build':
      switch (eventState(event, now)) {
        case 'running':
          return event.details.status === 'WORKING' ? m.runningFor(elapsed(event, now)) : m.queuedFor(elapsed(event, now));
        case 'unknown':
          return m.releaseStale(event.details.status.toLowerCase(), RELEASE_STALE_MS / 60_000);
        default:
          return describeRelease(event.ok, event.details, m);
      }
    case 'container_start':
      return describeStart(event, history, m);
    case 'scrape': {
      const state = eventState(event, now);
      const text =
        state === 'running'
          ? m.runningFor(elapsed(event, now))
          : state === 'unknown'
            ? m.scrapeStopped(scrapeLimitMs(event.details) / 60_000)
            : describeScrape(event.details, t);
      const trigger = event.details.trigger === 'manual' ? m.manual : event.details.trigger === 'schedule' ? m.scheduled : undefined;
      return [text, trigger, event.details.newerImage && m.outdated(event.details.newerImage.slice(0, 7))].filter(Boolean).join(' · ');
    }
    case 'categorize': {
      const state = eventState(event, now);
      const text =
        state === 'running'
          ? m.runningFor(elapsed(event, now))
          : state === 'unknown'
            ? m.categorizeStopped(CATEGORIZE_STALE_MS / 60_000)
            : describeCategorize(event.ok, event.details, t);
      return `${text} · ${event.details.trigger === 'manual' ? m.manual : m.afterScrape}`;
    }
  }
}

/**
 * e.g. "40 checked: 25 from the name map, 15 by gemini (12 new names) · 4 need a category ·
 * 38 changed · 3 names failed: Timed out after 90s · 1m 52s".
 */
function describeCategorize(ok: boolean, details: CategorizeEventDetails, t: Messages): string {
  const m = t.system;
  const { considered, failedNames, error, durationMs } = details;
  if (!ok && failedNames === 0) {
    // No name failed, so the run itself did.
    return `${m.failed(error ?? m.unknownError)} · ${m.duration(formatDuration(durationMs))}`;
  }
  const [sources, ...rest] = runParts(details, t.transactions);
  const parts = [m.checked(considered, sources!), ...rest];
  if (failedNames > 0) {
    parts.push(m.namesFailed(failedNames, error ?? undefined));
  }
  parts.push(m.duration(formatDuration(durationMs)));
  return parts.join(' · ');
}

// A step that never ran, because an earlier one failed or the build was stopped.
const NOT_RUN = new Set(['QUEUED', 'CANCELLED', 'STATUS_UNKNOWN']);

/** e.g. "Tests passed · image built · deployed to Firebase · image pushed · 9m 12s". */
function describeRelease(ok: boolean, { status, failedStep, durationMs, steps, error }: BuildEventDetails, m: Messages['system']): string {
  if (!steps) {
    // Recorded before steps were kept (and before the pipeline deployed).
    const outcome = ok ? m.oldPassed : m.oldFailed(status, failedStep ?? undefined);
    return `${outcome} · ${m.duration(formatDuration(durationMs))}`;
  }
  const parts = steps.flatMap(({ id, status: stepStatus }) => {
    const [passed, failed] = m.steps[id] ?? [m.stepPassed(id), m.stepFailed(id)];
    if (stepStatus === 'SUCCESS') {
      return [passed];
    }
    return NOT_RUN.has(stepStatus) ? [] : [stepStatus === 'TIMEOUT' ? m.timedOut(failed) : failed];
  });
  if (!ok && parts.length === steps.filter((step) => step.status === 'SUCCESS').length) {
    // No step failed: the build as a whole was cancelled or timed out.
    parts.push(status.toLowerCase().replace(/_/g, ' '));
  }
  parts.push(ok ? m.imagePushed : m.imageNotPushed);
  if (error) {
    parts.push(error);
  }
  parts.push(m.duration(formatDuration(durationMs)));
  const text = parts.join(' · ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A start of the scraper container on the NAS: a new version (the daily update) or the same one again (a restart). */
function describeStart(event: SystemEvent, history: readonly SystemEvent[], m: Messages['system']): string {
  const index = history.findIndex((other) => other.id === event.id);
  const previous = index < 0 ? undefined : history.slice(index + 1).find((other) => other.kind === 'container_start');
  if (!previous || !event.imageVersion || !previous.imageVersion) {
    return m.started;
  }
  return event.imageVersion === previous.imageVersion ? m.restarted : m.updated(shortVersion(previous.imageVersion));
}

// Scrapes the NAS cron started (and older events, which have no trigger) name no trigger.
function describeScrape({ results, error, durationMs, skipped = [] }: ScrapeEventDetails, t: Messages): string {
  const m = t.system;
  if (error) {
    return m.failed(error);
  }
  const outcomes = Object.entries(results);
  const upToDate = skipped.length > 0 ? [t.settings.upToDate(skipped.join(', '))] : [];
  if (outcomes.length === 0 && upToDate.length > 0) {
    return upToDate[0];
  }
  const failures = outcomes.flatMap(([id, result]) => (result.status === 'error' ? [`${id}: ${result.message}`] : []));
  if (failures.length > 0) {
    return [...failures, ...upToDate].join(' · ');
  }
  const accounts = outcomes.reduce((sum, [, r]) => sum + (r.status === 'ok' ? r.accountsUpdated : 0), 0);
  const upserted = outcomes.reduce((sum, [, r]) => sum + (r.status === 'ok' ? r.transactionsUpserted : 0), 0);
  return [m.accounts(accounts), m.upserted(upserted), ...scrapedFrom(results, m), ...upToDate, m.duration(formatDuration(durationMs))].join(' · ');
}

/**
 * The day each account was scraped from, e.g. "from 01/07/2026", once when all share it
 * (a chosen start date), else per account (each from its own last scrape). Empty when no
 * result has one.
 */
function scrapedFrom(results: ScrapeEventDetails['results'], m: Messages['system']): string[] {
  const days = Object.entries(results).flatMap(([id, result]) =>
    result.status === 'ok' && result.startDate ? [{ id, day: formatDateTime(result.startDate).split(',')[0] }] : []
  );
  if (days.length === 0) {
    return [];
  }
  if (days.every(({ day }) => day === days[0].day)) {
    return [m.from(days[0].day)];
  }
  return [m.from(days.map(({ id, day }) => `${day} (${id})`).join(', '))];
}

/**
 * Warning for the status line when scraping seems to have stopped: no successful scrape
 * within SCRAPE_WARNING_DAYS, or none recorded at all. Undefined when all is well.
 */
export function scrapeWarning(lastSuccessfulScrapeIso: string | null, now: Date, m: Messages['system'] = en.system): string | undefined {
  if (!lastSuccessfulScrapeIso) {
    return m.noSuccess;
  }
  const days = Math.floor((now.getTime() - Date.parse(lastSuccessfulScrapeIso)) / DAY_MS);
  return days >= SCRAPE_WARNING_DAYS
    ? m.noSuccessFor(days, formatDateTime(lastSuccessfulScrapeIso))
    : undefined;
}
