// Pure builders for the events the scraper adds to `system_events` (Admin tab history).
import type { FirestoreSystemEventDoc, ScrapeConfigResult, ScrapeTrigger } from '@finance-lab/shared';

/**
 * Git commit this image was built from. Cloud Build passes it as a Docker build argument
 * (scraper-service/cloudbuild.yaml); null for local runs.
 */
export function readImageVersion(env: Record<string, string | undefined>): string | null {
  return env.IMAGE_VERSION?.trim() || null;
}

/** Written once when the container starts: after an image swap or a NAS reboot. */
export function containerStartEvent(imageVersion: string | null, now: Date): FirestoreSystemEventDoc {
  return { kind: 'container_start', atIso: now.toISOString(), imageVersion, ok: true, details: {} };
}

/**
 * Written at the end of every /run-scrape. `ok` only when every config succeeded, so one
 * failing card is enough for the dashboard to flag the run.
 */
export function scrapeEvent(params: {
  imageVersion: string | null;
  startedAt: Date;
  finishedAt: Date;
  results?: Record<string, ScrapeConfigResult>;
  error?: string;
  trigger: ScrapeTrigger;
}): FirestoreSystemEventDoc {
  const results = params.results ?? {};
  const outcomes = Object.values(results);
  const ok = !params.error && outcomes.length > 0 && outcomes.every((result) => result.status === 'ok');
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
      trigger: params.trigger
    }
  };
}
