// Pure rules for the system history: turning Cloud Build notifications into events.
// No Firebase imports; unit-tested in logic.test.ts.
import type { SystemEventDoc } from './api.js';

const FINAL_STATUSES = new Set(['SUCCESS', 'FAILURE', 'INTERNAL_ERROR', 'TIMEOUT', 'CANCELLED', 'EXPIRED']);
// Before a build finishes Cloud Build publishes QUEUED (or PENDING) and then WORKING.
const IN_PROGRESS_STATUSES = new Set(['PENDING', 'QUEUED', 'WORKING']);

/** How far along a build is: 0 waiting to start, 1 running, 2 finished. */
function stage(status: string): number {
  return FINAL_STATUSES.has(status) ? 2 : status === 'WORKING' ? 1 : 0;
}

/**
 * Whether a notification may overwrite the stored record of the same build. Pub/Sub does
 * not keep order, so a late WORKING must not turn a finished build back into a running one.
 * The same stage replaces, so a redelivered final message still writes.
 */
export function shouldReplaceBuild(storedStatus: string | undefined, incomingStatus: string): boolean {
  return storedStatus === undefined || stage(incomingStatus) >= stage(storedStatus);
}

interface CloudBuildStep {
  id?: string;
  name?: string;
  status?: string;
}

/** The fields this module reads from a Cloud Build `Build` resource (the Pub/Sub message body). */
export interface CloudBuildMessage {
  id?: string;
  status?: string;
  createTime?: string;
  startTime?: string;
  finishTime?: string;
  logUrl?: string;
  /** Set when a trigger started the build; empty for Firebase's own deploy builds. */
  buildTriggerId?: string;
  steps?: CloudBuildStep[];
  substitutions?: Record<string, string>;
  failureInfo?: { type?: string; detail?: string };
  /** What each step wrote to $BUILDER_OUTPUT/output, base64, in step order. */
  results?: { buildStepOutputs?: string[] };
}

/** The step whose output is the scraper image's fingerprint (cloudbuild.yaml, ADR-021). */
const FINGERPRINT_STEP = 'fingerprint';

/**
 * The scraper fingerprint a passed build reports, or undefined: none before it passed,
 * or when the step is missing or wrote something else.
 */
export function scraperFingerprintOf(build: CloudBuildMessage): string | undefined {
  const index = build.steps?.findIndex((step) => step.id === FINGERPRINT_STEP) ?? -1;
  const output = index >= 0 ? build.results?.buildStepOutputs?.[index] : undefined;
  if (build.status !== 'SUCCESS' || !output) {
    return undefined;
  }
  const text = Buffer.from(output, 'base64').toString('utf8').trim();
  return /^[0-9a-f]{12}$/.test(text) ? text : undefined;
}

/**
 * Converts a Cloud Build notification into a `build` event (a release: tests, image,
 * Firebase deploy; ADR-014), or null for a message without an id, a status this module
 * does not know, or a build no trigger started. `firebase deploy` also packages each
 * function with Cloud Build; those builds have no trigger, so they are not releases.
 * A build still queued or running is recorded too, at its start time; its finish
 * overwrites it (same document) and moves it to the finish time.
 */
export function buildEventFromMessage(build: CloudBuildMessage): SystemEventDoc | null {
  if (!build.id || !build.buildTriggerId || !build.status) {
    return null;
  }
  const finished = FINAL_STATUSES.has(build.status);
  if (!finished && !IN_PROGRESS_STATUSES.has(build.status)) {
    return null;
  }
  const ok = build.status === 'SUCCESS';
  const scraperFingerprint = scraperFingerprintOf(build);
  const failed = finished
    ? build.steps?.find((step) => step.status && !['SUCCESS', 'QUEUED', 'CANCELLED'].includes(step.status))
    : undefined;
  const start = parseTime(build.startTime);
  const finish = parseTime(build.finishTime);
  // A queued build has no start time yet.
  const at = finished ? finish : parseTime(build.startTime ?? build.createTime);
  return {
    kind: 'build',
    atIso: new Date(Number.isNaN(at) ? Date.now() : at).toISOString(),
    imageVersion: build.substitutions?.COMMIT_SHA || null,
    ok,
    details: {
      buildId: build.id,
      status: build.status,
      failedStep: failed?.id ?? failed?.name ?? null,
      durationMs: !finished || Number.isNaN(start) || Number.isNaN(finish) ? null : finish - start,
      logUrl: build.logUrl ?? null,
      // Firestore refuses undefined, so every field gets a value.
      steps: (build.steps ?? []).map((step) => ({ id: step.id ?? step.name ?? 'step', status: step.status ?? 'STATUS_UNKNOWN' })),
      error: finished && !ok ? build.failureInfo?.detail?.trim() || null : null,
      ...(scraperFingerprint && { scraperFingerprint })
    }
  };
}

function parseTime(iso: string | undefined): number {
  return iso ? Date.parse(iso) : Number.NaN;
}
