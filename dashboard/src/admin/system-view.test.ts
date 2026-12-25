import { describe, expect, it } from 'vitest';
import type { SystemEvent } from '../../../functions/src/system/api.js';
import { anyRunning, describeEvent, eventState, filterEvents, scrapeWarning, shortVersion } from './system-view.js';
import { he } from '../i18n/he.js';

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

const categorize: SystemEvent = {
  id: 'c1',
  kind: 'categorize',
  atIso: '2026-12-21T04:04:00.000Z',
  imageVersion: null,
  ok: true,
  details: {
    trigger: 'scrape',
    considered: 40,
    categorized: 38,
    fromMap: 25,
    fromAi: 15,
    needCategory: 4,
    model: 'gemini',
    newNames: 12,
    askEachTimeNames: 3,
    failedNames: 0,
    error: null,
    durationMs: 112_000
  }
};

describe('anyRunning', () => {
  it('is true while an event runs, not once it finished or gave up', () => {
    expect(anyRunning([build, running], now)).toBe(true);
    expect(anyRunning([build, { ...running, atIso: '2026-12-21T11:00:00.000Z' }], now)).toBe(false);
    expect(anyRunning([], now)).toBe(false);
  });
});

describe('filterEvents', () => {
  it('keeps all, or one kind', () => {
    expect(filterEvents([build, start, scrape], 'all')).toHaveLength(3);
    expect(filterEvents([build, start, scrape], 'scrape')).toEqual([scrape]);
    expect(filterEvents([build, categorize, scrape], 'categorize')).toEqual([categorize]);
  });

  it('keeps only failed events, and releases with no result, when asked', () => {
    const failedScrape: SystemEvent = { ...scrape, id: 'r2', ok: false };
    const stuck: SystemEvent = { ...running, id: 'build-b3', atIso: '2026-12-21T11:00:00.000Z' };
    const events = [build, running, stuck, scrape, failedScrape];
    expect(filterEvents(events, 'all', true, now)).toEqual([stuck, failedScrape]);
    expect(filterEvents(events, 'scrape', true, now)).toEqual([failedScrape]);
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
    expect(describeEvent(running, now)).toBe('Running… 5m 0s');
    expect(describeEvent({ ...running, details: { ...running.details, status: 'QUEUED' } }, now)).toBe('Queued… 5m 0s');
    expect(describeEvent({ ...running, atIso: '2026-12-21T12:00:03.000Z' }, now)).toBe('Running… 0s');
  });

  it('says when a running release never reported a result', () => {
    expect(describeEvent({ ...running, atIso: '2026-12-21T11:00:00.000Z' }, now)).toBe(
      'Still working after 30 minutes; no result received, see the log'
    );
  });

  it('describes a categorization run', () => {
    expect(describeEvent(categorize, now)).toBe(
      '40 checked: 25 from the name map, 15 by gemini (12 new names) · 4 need a category · 38 changed · 1m 52s · after scrape'
    );
  });

  it('shows the names a categorization run failed on, and why', () => {
    const failed: SystemEvent = {
      ...categorize,
      ok: false,
      details: { ...categorize.details, trigger: 'manual', failedNames: 1, askEachTimeNames: 0, error: 'Timed out after 90s' }
    };
    expect(describeEvent(failed, now)).toBe(
      '40 checked: 25 from the name map, 15 by gemini (12 new names) · 4 need a category · 38 changed · 1 name failed: Timed out after 90s · 1m 52s · manual'
    );
  });

  it('describes a categorization run recorded before the counts were kept', () => {
    const { fromMap: _fromMap, fromAi: _fromAi, needCategory: _needCategory, ...older } = categorize.kind === 'categorize' ? categorize.details : ({} as never);
    expect(describeEvent({ ...categorize, details: older } as SystemEvent, now)).toBe(
      '40 checked: 38 categorized · 12 new names from gemini · 1m 52s · after scrape'
    );
  });

  it('shows a categorization run in progress, and one that never ended', () => {
    const started: SystemEvent = { ...categorize, atIso: '2026-12-21T11:58:00.000Z', ok: false, details: { ...categorize.details, running: true } };
    expect(eventState(started, now)).toBe('running');
    expect(describeEvent(started, now)).toBe('Running… 2m 0s · after scrape');
    const stopped: SystemEvent = { ...started, atIso: '2026-12-21T11:49:00.000Z' };
    expect(eventState(stopped, now)).toBe('unknown');
    expect(describeEvent(stopped, now)).toBe('No result after 10 minutes: stopped at the function time limit, see the function logs · after scrape');
    expect(filterEvents([started, stopped], 'all', true, now)).toEqual([stopped]);
  });

  it('describes a categorization run with no AI call, or one that failed as a whole', () => {
    const known: SystemEvent = {
      ...categorize,
      details: { ...categorize.details, model: null, fromMap: 40, fromAi: 0, needCategory: 0, newNames: 0, askEachTimeNames: 0 }
    };
    expect(describeEvent(known, now)).toBe('40 checked: 40 from the name map · 38 changed · 1m 52s · after scrape');
    const broken: SystemEvent = { ...categorize, ok: false, details: { ...categorize.details, error: 'Firestore unavailable' } };
    expect(describeEvent(broken, now)).toBe('Failed: Firestore unavailable · 1m 52s · after scrape');
  });

  it('tells a scraper update from a restart by the start before it', () => {
    const restart: SystemEvent = { ...start, id: 's2', atIso: '2026-12-21T05:00:00.000Z' };
    const update: SystemEvent = { ...start, id: 's3', atIso: '2026-12-22T03:00:00.000Z', imageVersion: 'b321eb6abcdef' };
    // Newest first, as the history arrives; other events in between do not matter.
    const history = [update, scrape, restart, start];
    expect(describeEvent(update, now, history)).toBe('Updated (was 4d0bee7)');
    expect(describeEvent(restart, now, history)).toBe('Restarted, same version');
  });

  it('describes a scraper start with no earlier start, or no version, to compare', () => {
    expect(describeEvent(start, now, [start])).toBe('Started');
    expect(describeEvent(start, now)).toBe('Started');
    const unknown: SystemEvent = { ...start, id: 's2', imageVersion: null };
    expect(describeEvent(unknown, now, [unknown, start])).toBe('Started');
  });

  it('sums a successful scrape', () => {
    expect(describeEvent(scrape, now)).toBe('3 accounts · 27 new/updated · from 11/12/2026 · 2m 14s');
  });

  it('names the start day once when every account shares it, else per account', () => {
    const two: SystemEvent = {
      ...scrape,
      details: { ...scrape.details, results: { isracard_main: okScrape, cal: { ...okScrape, startDate: '2026-07-01T00:00:00.000Z' } } }
    } as SystemEvent;
    expect(describeEvent(two, now)).toContain('· from 11/12/2026 (isracard_main), 01/07/2026 (cal) ·');
  });

  it('speaks Hebrew with the Hebrew messages', () => {
    expect(describeEvent(scrape, now, [], he)).toBe(
      '3 חשבונות · 27 תנועות חדשות או מעודכנות · החל מ-\u206611/12/2026\u2069 · \u20662m 14s\u2069'
    );
    expect(describeEvent(start, now, [], he)).toBe('הופעל');
    expect(scrapeWarning(null, now, he.system)).toBe('עדיין לא נרשמה משיכת תנועות מוצלחת.');
  });

  it('warns when the scraper ran an older image than the newest release', () => {
    const outdated: SystemEvent = { ...scrape, details: { ...scrape.details, trigger: 'manual', newerImage: 'e56411b0123' } } as SystemEvent;
    expect(describeEvent(outdated, now)).toBe(
      '3 accounts · 27 new/updated · from 11/12/2026 · 2m 14s · manual · ⚠ Scraper out of date: release e56411b has a newer scraper, run nas-update.sh'
    );
  });

  it('names the accounts a scrape skipped as already up to date', () => {
    const some: SystemEvent = { ...scrape, details: { ...scrape.details, skipped: ['cal'] } } as SystemEvent;
    expect(describeEvent(some, now)).toBe('3 accounts · 27 new/updated · from 11/12/2026 · cal already up to date · 2m 14s');
    const all: SystemEvent = { ...scrape, details: { ...scrape.details, results: {}, skipped: ['cal', 'leumi'] } } as SystemEvent;
    expect(describeEvent(all, now)).toBe('cal, leumi already up to date');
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
    expect(describeEvent(at('manual'), now)).toBe('3 accounts · 27 new/updated · from 11/12/2026 · 2m 14s · manual');
    expect(describeEvent(at('schedule'), now)).toMatch(/ · scheduled$/);
    expect(describeEvent(at('http'), now)).toBe('3 accounts · 27 new/updated · from 11/12/2026 · 2m 14s');
  });

  it('shows a scrape in progress, and one that stopped after 2 minutes per planned account', () => {
    const started: SystemEvent = {
      ...scrape,
      atIso: '2026-12-21T11:55:00.000Z',
      ok: false,
      details: { startedAtIso: '2026-12-21T11:55:00.000Z', durationMs: 0, results: {}, trigger: 'manual', running: true, plannedAccounts: 3 }
    };
    expect(eventState(started, now)).toBe('running');
    expect(describeEvent(started, now)).toBe('Running… 5m 0s · manual');
    const stopped: SystemEvent = { ...started, atIso: '2026-12-21T11:53:59.000Z' };
    expect(eventState(stopped, now)).toBe('unknown');
    expect(describeEvent(stopped, now)).toBe('No result after 6 minutes: the scraper stopped mid-run, see the scraper logs · manual');
    expect(filterEvents([started, stopped], 'all', true, now)).toEqual([stopped]);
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
