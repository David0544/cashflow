import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { buildEventFromMessage, shouldReplaceBuild, type CloudBuildMessage } from './logic.js';

const finished: CloudBuildMessage = {
  id: 'b1',
  status: 'SUCCESS',
  startTime: '2026-12-20T18:35:00.000Z',
  finishTime: '2026-12-20T18:41:30.000Z',
  logUrl: 'https://console.cloud.google.com/cloud-build/builds/b1',
  buildTriggerId: 'trigger-1',
  steps: [
    { id: 'test', status: 'SUCCESS' },
    { id: 'build', status: 'SUCCESS' }
  ],
  substitutions: { COMMIT_SHA: 'abc123' }
};

describe('buildEventFromMessage', () => {
  it('records a successful build', () => {
    expect(buildEventFromMessage(finished)).toEqual({
      kind: 'build',
      atIso: '2026-12-20T18:41:30.000Z',
      imageVersion: 'abc123',
      ok: true,
      details: {
        buildId: 'b1',
        status: 'SUCCESS',
        failedStep: null,
        durationMs: 390000,
        logUrl: 'https://console.cloud.google.com/cloud-build/builds/b1',
        steps: [
          { id: 'test', status: 'SUCCESS' },
          { id: 'build', status: 'SUCCESS' }
        ],
        error: null
      }
    });
  });

  it('names the step that failed', () => {
    const event = buildEventFromMessage({
      ...finished,
      status: 'FAILURE',
      steps: [
        { id: 'test', status: 'SUCCESS' },
        { id: 'build', status: 'FAILURE' }
      ],
      failureInfo: { type: 'USER_BUILD_STEP', detail: 'Build step failure: build step 1 failed ' }
    });
    expect(event).toMatchObject({ ok: false, details: { status: 'FAILURE', failedStep: 'build', error: 'Build step failure: build step 1 failed' } });
  });

  it('records a running build at its start time, without outcome', () => {
    const event = buildEventFromMessage({
      ...finished,
      status: 'WORKING',
      finishTime: undefined,
      steps: [
        { id: 'test', status: 'WORKING' },
        { id: 'build', status: 'QUEUED' }
      ]
    });
    expect(event).toMatchObject({
      atIso: '2026-12-20T18:35:00.000Z',
      ok: false,
      details: { status: 'WORKING', failedStep: null, durationMs: null, error: null }
    });
  });

  it('records a queued build at its creation time', () => {
    const event = buildEventFromMessage({
      ...finished,
      status: 'QUEUED',
      createTime: '2026-12-20T18:34:50.000Z',
      startTime: undefined,
      finishTime: undefined
    });
    expect(event).toMatchObject({ atIso: '2026-12-20T18:34:50.000Z', ok: false, details: { status: 'QUEUED' } });
  });

  it('ignores a status it does not know', () => {
    expect(buildEventFromMessage({ ...finished, status: 'STATUS_UNKNOWN' })).toBeNull();
  });

  it('ignores a build no trigger started, such as a functions deploy', () => {
    expect(buildEventFromMessage({ ...finished, buildTriggerId: undefined })).toBeNull();
  });

  it('keeps a build without commit or times', () => {
    const event = buildEventFromMessage({ id: 'b2', status: 'TIMEOUT', buildTriggerId: 'trigger-1' });
    expect(event).toMatchObject({ imageVersion: null, ok: false, details: { durationMs: null, logUrl: null } });
  });
});

describe('shouldReplaceBuild', () => {
  it('writes the first status of a build', () => {
    expect(shouldReplaceBuild(undefined, 'QUEUED')).toBe(true);
  });

  it('moves a build forward', () => {
    expect(shouldReplaceBuild('QUEUED', 'WORKING')).toBe(true);
    expect(shouldReplaceBuild('WORKING', 'SUCCESS')).toBe(true);
    expect(shouldReplaceBuild('QUEUED', 'FAILURE')).toBe(true);
  });

  it('never moves a build back when messages arrive out of order', () => {
    expect(shouldReplaceBuild('SUCCESS', 'WORKING')).toBe(false);
    expect(shouldReplaceBuild('FAILURE', 'QUEUED')).toBe(false);
    expect(shouldReplaceBuild('WORKING', 'QUEUED')).toBe(false);
  });

  it('rewrites a redelivered status', () => {
    expect(shouldReplaceBuild('SUCCESS', 'SUCCESS')).toBe(true);
    expect(shouldReplaceBuild('WORKING', 'WORKING')).toBe(true);
  });
});
