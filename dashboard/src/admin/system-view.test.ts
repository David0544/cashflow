import { describe, expect, it } from 'vitest';
import type { SystemEvent } from '../../../functions/src/system/api.js';
import { describeEvent, filterEvents, scrapeWarning, shortVersion } from './system-view.js';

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
  it('describes a passed build', () => {
    expect(describeEvent(build)).toBe('Tests passed, image pushed · 6m 30s');
  });

  it('names the failed step of a build', () => {
    const failed: SystemEvent = { ...build, ok: false, details: { ...build.details, status: 'FAILURE', failedStep: 'build' } };
    expect(describeEvent(failed)).toBe('FAILURE at step "build"; no image pushed · 6m 30s');
  });

  it('describes a container start', () => {
    expect(describeEvent(start)).toBe('Scraper container started on the NAS');
  });

  it('sums a successful scrape', () => {
    expect(describeEvent(scrape)).toBe('3 accounts · 27 new/updated · 2m 14s');
  });

  it('lists failed configs of a scrape', () => {
    const failed: SystemEvent = {
      ...scrape,
      ok: false,
      details: { ...scrape.details, results: { isracard_main: okScrape, max_card: { status: 'error', message: 'Login failed' } } }
    };
    expect(describeEvent(failed)).toBe('max_card: Login failed');
  });

  it('marks manual and scheduled scrapes, not cron ones', () => {
    const at = (trigger: 'http' | 'manual' | 'schedule'): SystemEvent =>
      ({ ...scrape, details: { ...scrape.details, trigger } }) as SystemEvent;
    expect(describeEvent(at('manual'))).toBe('3 accounts · 27 new/updated · 2m 14s · manual');
    expect(describeEvent(at('schedule'))).toMatch(/ · scheduled$/);
    expect(describeEvent(at('http'))).toBe('3 accounts · 27 new/updated · 2m 14s');
  });

  it('shows a run that failed before any config', () => {
    const failed: SystemEvent = { ...scrape, ok: false, details: { ...scrape.details, results: {}, error: 'Secret not found' } };
    expect(describeEvent(failed)).toBe('Failed: Secret not found');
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
