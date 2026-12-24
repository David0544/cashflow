// Pure builders for the events the scraper adds to `system_events` (System tab history).
import type { FirestoreSystemEventDoc, ScrapeConfigResult, ScrapeTrigger } from '@finance-lab/shared';

/**
 * Git commit this image was built from. Cloud Build passes it as a Docker build argument
 * (cloudbuild.yaml); null for local runs.
 */
export function readImageVersion(env: Record<string, string | undefined>): string | null {
  return env.IMAGE_VERSION?.trim() || null;
}

/** Fingerprint of the files this image was built from (ADR-021); null for local runs. */
export function readImageFingerprint(env: Record<string, string | undefined>): string | null {
  return env.IMAGE_FINGERPRINT?.trim() || null;
}

/** The newest passed release, as far as the image check needs it. */
export interface LatestRelease {
  imageVersion: string | null;
  scraperFingerprint?: string;
}

/**
 * The newest release's commit when it ships a different scraper image than this one, so
 * the scrape's event can say the NAS is out of date; else undefined. Undefined too when
 * it cannot tell: a local run (no fingerprint), no release yet, or a release from before
 * fingerprints. A dashboard-only release ships the same fingerprint, so it never warns.
 */
export function newerImageThan(ownFingerprint: string | null, latest: LatestRelease | undefined): string | undefined {
  if (!ownFingerprint || !latest?.scraperFingerprint || latest.scraperFingerprint === ownFingerprint) {
    return undefined;
  }
  return latest.imageVersion ?? 'unknown';
}

/** Written once when the container starts: after an image swap or a NAS reboot. */
export function containerStartEvent(imageVersion: string | null, now: Date): FirestoreSystemEventDoc {
  return { kind: 'container_start', atIso: now.toISOString(), imageVersion, ok: true, details: {} };
}

/**
 * Written when a run starts scraping, shown as running in the System tab; the run's
 * scrapeEvent replaces it. A run whose container stops first stays running, and the
 * dashboard gives up on it after 2 minutes per planned account.
 */
export function scrapeStartEvent(params: {
  imageVersion: string | null;
  startedAt: Date;
  plannedAccounts: number;
  trigger: ScrapeTrigger;
}): FirestoreSystemEventDoc {
  return {
    kind: 'scrape',
    atIso: params.startedAt.toISOString(),
    imageVersion: params.imageVersion,
    ok: false,
    details: {
      startedAtIso: params.startedAt.toISOString(),
      durationMs: 0,
      results: {},
      trigger: params.trigger,
      running: true,
      plannedAccounts: params.plannedAccounts
    }
  };
}

/**
 * Written at the end of every run. `ok` only when every config scraped succeeded, so one
 * failing card is enough for the dashboard to flag the run; a run that skipped every
 * account as already up to date is ok too, as their data is fresh.
 */
export function scrapeEvent(params: {
  imageVersion: string | null;
  startedAt: Date;
  finishedAt: Date;
  results?: Record<string, ScrapeConfigResult>;
  skipped?: string[];
  error?: string;
  trigger: ScrapeTrigger;
  /** See newerImageThan. */
  newerImage?: string;
}): FirestoreSystemEventDoc {
  const results = params.results ?? {};
  const skipped = params.skipped ?? [];
  const outcomes = Object.values(results);
  const ok = !params.error && outcomes.length + skipped.length > 0 && outcomes.every((result) => result.status === 'ok');
  return {
    kind: 'scrape',
    atIso: params.finishedAt.toISOString(),
    imageVersion: params.imageVersion,
    ok,
    details: {
      startedAtIso: params.startedAt.toISOString(),
      durationMs: params.finishedAt.getTime() - params.startedAt.getTime(),
      results,
      ...(params.error ? { error: params.error } : {}),
      ...(skipped.length > 0 ? { skipped } : {}),
      ...(params.newerImage ? { newerImage: params.newerImage } : {}),
      trigger: params.trigger
    }
  };
}
