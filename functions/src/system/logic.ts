// Pure rules for the system history: turning Cloud Build notifications into events.
// No Firebase imports; unit-tested in logic.test.ts.
import type { SystemEventDoc } from './api.js';

// Cloud Build also publishes QUEUED and WORKING; only a finished build is an event.
const FINAL_STATUSES = new Set(['SUCCESS', 'FAILURE', 'INTERNAL_ERROR', 'TIMEOUT', 'CANCELLED', 'EXPIRED']);

interface CloudBuildStep {
  id?: string;
  name?: string;
  status?: string;
}

/** The fields this module reads from a Cloud Build `Build` resource (the Pub/Sub message body). */
export interface CloudBuildMessage {
  id?: string;
  status?: string;
  startTime?: string;
  finishTime?: string;
  logUrl?: string;
  /** Set when a trigger started the build; empty for Firebase's own deploy builds. */
  buildTriggerId?: string;
  steps?: CloudBuildStep[];
  substitutions?: Record<string, string>;
  failureInfo?: { type?: string; detail?: string };
}

/**
 * Converts a Cloud Build notification into a `build` event (a release: tests, image,
 * Firebase deploy; ADR-014), or null for a build that has not finished yet, a message
 * without an id, or a build no trigger started. `firebase deploy` also packages each
 * function with Cloud Build; those builds have no trigger, so they are not releases.
 */
export function buildEventFromMessage(build: CloudBuildMessage): SystemEventDoc | null {
  if (!build.id || !build.buildTriggerId || !build.status || !FINAL_STATUSES.has(build.status)) {
    return null;
  }
  const ok = build.status === 'SUCCESS';
  const failed = build.steps?.find((step) => step.status && !['SUCCESS', 'QUEUED', 'CANCELLED'].includes(step.status));
  const start = build.startTime ? Date.parse(build.startTime) : Number.NaN;
  const finish = build.finishTime ? Date.parse(build.finishTime) : Number.NaN;
  return {
    kind: 'build',
    atIso: new Date(Number.isNaN(finish) ? Date.now() : finish).toISOString(),
    imageVersion: build.substitutions?.COMMIT_SHA || null,
    ok,
    details: {
      buildId: build.id,
      status: build.status,
      failedStep: ok ? null : (failed?.id ?? failed?.name ?? null),
      durationMs: Number.isNaN(start) || Number.isNaN(finish) ? null : finish - start,
      logUrl: build.logUrl ?? null,
      // Firestore refuses undefined, so every field gets a value.
      steps: (build.steps ?? []).map((step) => ({ id: step.id ?? step.name ?? 'step', status: step.status ?? 'STATUS_UNKNOWN' })),
      error: ok ? null : build.failureInfo?.detail?.trim() || null
    }
  };
}
