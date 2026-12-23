import { describe, expect, it } from 'vitest';
import type { SystemEvent } from '../../../functions/src/system/api.js';
import { describeEvent, eventState, filterEvents, scrapeWarning, shortVersion } from './system-view.js';

const okScrape = {
  status: 'ok' as const,
  startDate: '2026-12-11T04:00:00.000Z',
  accountsUpdated: 3,
  transactionsUpserted: 27,
  transactionsSkipped: 0,
  stalePendingRemoved: 0
};

const build: SystemEvent = {
  id: 'build-b1',
  kind: 'build',
  atIso: '2026-12-20T18:41:30.000Z',
  imageVersion: '4d0bee7abcdef',
  ok: true,
  details: { buildId: 'b1', status: 'SUCCESS', failedStep: null, durationMs: 390_000, logUrl: null }
};
const start: SystemEvent = {
  id: 's1',
  kind: 'container_start',
  atIso: '2026-12-21T03:00:41.000Z',
  imageVersion: '4d0bee7abcdef',
  ok: true,
  details: {}
};
const scrape: SystemEvent = {
  id: 'r1',
  kind: 'scrape',
  atIso: '2026-12-21T04:02:14.000Z',
  imageVersion: '4d0bee7abcdef',
  ok: true,
  details: { startedAtIso: '2026-12-21T04:00:00.000Z', durationMs: 134_000, results: { isracard_main: okScrape } }
};

const now = new Date('2026-12-21T12:00:00.000Z');

const running: SystemEvent = {
  ...build,
  atIso: '2026-12-21T11:55:00.000Z',
  ok: false,
  details: { ...build.details, status: 'WORKING', durationMs: null, steps: [{ id: 'test', status: 'WORKING' }], error: null }
};

describe('eventState', () => {
  it('follows ok for finished events', () => {
    expect(eventState(build, now)).toBe('ok');
    expect(eventState({ ...scrape, ok: false }, now)).toBe('failed');
  });

  it('shows a queued or running release as running', () => {
    expect(eventState(running, now)).toBe('running');
    expect(eventState({ ...running, details: { ...running.details, status: 'QUEUED' } }, now)).toBe('running');
  });

  it('gives up on a release running longer than the pipeline timeout', () => {
    expect(eventState({ ...running, atIso: '2026-12-21T11:30:00.000Z' }, now)).toBe('running');
    expect(eventState({ ...running, atIso: '2026-12-21T11:29:00.000Z' }, now)).toBe('unknown');
  });
});

describe('filterEvents', () => {
  it('keeps all, or one kind', () => {
    expect(filterEvents([build, start, scrape], 'all')).toHaveLength(3);
    expect(filterEvents([build, start, scrape], 'scrape')).toEqual([scrape]);
  });
});

describe('shortVersion', () => {
  it('shortens a commit, or shows a dash', () => {
    expect(shortVersion('4d0bee7abcdef')).toBe('4d0bee7');
    expect(shortVersion(null)).toBe('—');
  });
});

describe('describeEvent', () => {
  it('describes a passed release recorded before steps were kept', () => {
    expect(describeEvent(build, now)).toBe('Tests passed, image pushed · 6m 30s');
  });

  it('names the failed step of a release recorded before steps were kept', () => {
    const failed: SystemEvent = { ...build, ok: false, details: { ...build.details, status: 'FAILURE', failedStep: 'build' } };
    expect(describeEvent(failed, now)).toBe('FAILURE at step "build"; no image pushed · 6m 30s');
  });

  const steps = (test: string, image: string, deploy: string) => [
    { id: 'test', status: test },
    { id: 'build', status: image },
    { id: 'deploy', status: deploy }
  ];

  it('lists what each step of a release did', () => {
    const passed: SystemEvent = { ...build, details: { ...build.details, steps: steps('SUCCESS', 'SUCCESS', 'SUCCESS'), error: null } };
    expect(describeEvent(passed, now)).toBe('Tests passed · image built · deployed to Firebase · image pushed · 6m 30s');
  });

  it('shows where a release failed, and why', () => {
    const failed: SystemEvent = {
      ...build,
      ok: false,
      details: { ...build.details, status: 'FAILURE', failedStep: 'deploy', steps: steps('SUCCESS', 'SUCCESS', 'FAILURE'), error: 'step exited with status 1' }
    };
    expect(describeEvent(failed, now)).toBe('Tests passed · image built · Firebase deploy failed · image not pushed · step exited with status 1 · 6m 30s');
  });

  it('skips steps that never ran, and names a release stopped as a whole', () => {
    const stopped: SystemEvent = {
      ...build,
      ok: false,
      details: { ...build.details, status: 'CANCELLED', failedStep: null, steps: steps('SUCCESS', 'CANCELLED', 'QUEUED'), error: null }
    };
    expect(describeEvent(stopped, now)).toBe('Tests passed · cancelled · image not pushed · 6m 30s');
  });

  it('describes a queued or running release', () => {
    expect(describeEvent(running, now)).toBe('Running…');
    expect(describeEvent({ ...running, details: { ...running.details, status: 'QUEUED' } }, now)).toBe('Queued…');
  });

  it('says when a running release never reported a result', () => {
    expect(describeEvent({ ...running, atIso: '2026-12-21T11:00:00.000Z' }, now)).toBe(
      'Still working after 30 minutes; no result received, see the log'
    );
  });

  it('describes a container start', () => {
    expect(describeEvent(start, now)).toBe('Scraper container started on the NAS');
  });

  it('sums a successful scrape', () => {
    expect(describeEvent(scrape, now)).toBe('3 accounts · 27 new/updated · 2m 14s');
  });

  it('lists failed configs of a scrape', () => {
    const failed: SystemEvent = {
      ...scrape,
      ok: false,
      details: { ...scrape.details, results: { isracard_main: okScrape, max_card: { status: 'error', message: 'Login failed' } } }
    };
    expect(describeEvent(failed, now)).toBe('max_card: Login failed');
  });

  it('marks manual and scheduled scrapes, not cron ones', () => {
    const at = (trigger: 'http' | 'manual' | 'schedule'): SystemEvent =>
      ({ ...scrape, details: { ...scrape.details, trigger } }) as SystemEvent;
    expect(describeEvent(at('manual'), now)).toBe('3 accounts · 27 new/updated · 2m 14s · manual');
    expect(describeEvent(at('schedule'), now)).toMatch(/ · scheduled$/);
    expect(describeEvent(at('http'), now)).toBe('3 accounts · 27 new/updated · 2m 14s');
  });

  it('shows a run that failed before any config', () => {
    const failed: SystemEvent = { ...scrape, ok: false, details: { ...scrape.details, results: {}, error: 'Secret not found' } };
    expect(describeEvent(failed, now)).toBe('Failed: Secret not found');
  });
});

describe('scrapeWarning', () => {
  const now = new Date('2026-12-26T10:00:00.000Z');

  it('stays quiet within the threshold', () => {
    expect(scrapeWarning('2026-12-22T04:00:00.000Z', now)).toBeUndefined();
  });

  it('warns after five days without a successful scrape', () => {
    expect(scrapeWarning('2026-12-21T04:00:00.000Z', now)).toMatch(/^No successful scrape for 5 days/);
  });

  it('warns when none was ever recorded', () => {
    expect(scrapeWarning(null, now)).toBe('No successful scrape recorded yet.');
  });
});
