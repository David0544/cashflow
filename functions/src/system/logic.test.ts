import { describe, expect, it } from 'vitest';
import { RequestError } from '../admin-access.js';
import { buildEventFromMessage, type CloudBuildMessage } from './logic.js';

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

  it.each(['QUEUED', 'WORKING'])('ignores a build that is still %s', (status) => {
    expect(buildEventFromMessage({ ...finished, status })).toBeNull();
  });

  it('ignores a build no trigger started, such as a functions deploy', () => {
    expect(buildEventFromMessage({ ...finished, buildTriggerId: undefined })).toBeNull();
  });

  it('keeps a build without commit or times', () => {
    const event = buildEventFromMessage({ id: 'b2', status: 'TIMEOUT', buildTriggerId: 'trigger-1' });
    expect(event).toMatchObject({ imageVersion: null, ok: false, details: { durationMs: null, logUrl: null } });
  });
});
