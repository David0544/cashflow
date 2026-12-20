// Pure rules for the system history: turning Cloud Build notifications into events and
// parsing list requests. No Firebase imports; unit-tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import type { ListSystemEventsRequest, SystemEventDoc } from './api.js';

/** Events per page in the Admin tab. */
export const PAGE_SIZE = 50;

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
}

/**
 * Converts a Cloud Build notification into a `build` event, or null for a build that has
 * not finished yet, a message without an id, or a build no trigger started. The project's
 * only trigger builds the scraper image; `firebase deploy` also packages each function with
 * Cloud Build, and those builds have no trigger, so they are not scraper builds.
 */
export function buildEventFromMessage(build: CloudBuildMessage): SystemEventDoc | null {
  if (!build.id || !build.buildTriggerId || !build.status || !FINAL_STATUSES.has(build.status)) {
    return null;
  }
  const failed = build.steps?.find((step) => step.status && !['SUCCESS', 'QUEUED', 'CANCELLED'].includes(step.status));
  const start = build.startTime ? Date.parse(build.startTime) : Number.NaN;
  const finish = build.finishTime ? Date.parse(build.finishTime) : Number.NaN;
  return {
    kind: 'build',
    atIso: new Date(Number.isNaN(finish) ? Date.now() : finish).toISOString(),
    imageVersion: build.substitutions?.COMMIT_SHA || null,
    ok: build.status === 'SUCCESS',
    details: {
      buildId: build.id,
      status: build.status,
      failedStep: build.status === 'SUCCESS' ? null : (failed?.id ?? failed?.name ?? null),
      durationMs: Number.isNaN(start) || Number.isNaN(finish) ? null : finish - start,
      logUrl: build.logUrl ?? null
    }
  };
}

/** Validates a listSystemEvents request: optional `before`, an ISO date-time. */
export function parseListRequest(data: unknown): ListSystemEventsRequest {
  if (data === undefined || data === null) {
    return {};
  }
  const before = (data as { before?: unknown }).before;
  if (before === undefined) {
    return {};
  }
  if (typeof before !== 'string' || Number.isNaN(Date.parse(before))) {
    throw new RequestError('invalid-argument', 'before must be an ISO date-time.');
  }
  return { before };
}
