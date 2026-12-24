import { describe, expect, it } from 'vitest';
import {
  containerStartEvent,
  newerImageThan,
  readImageFingerprint,
  readImageVersion,
  scrapeEvent,
  scrapeStartEvent
} from './system-events.js';

const startedAt = new Date('2026-12-21T04:00:00.000Z');
const finishedAt = new Date('2026-12-21T04:02:14.000Z');
const okResult = {
  status: 'ok' as const,
  startDate: '2026-12-11T04:00:00.000Z',
  accountsUpdated: 3,
  transactionsUpserted: 27,
  transactionsSkipped: 0,
  stalePendingRemoved: 0
};

describe('readImageVersion', () => {
  it('reads the build argument, or null when missing', () => {
    expect(readImageVersion({ IMAGE_VERSION: ' abc123 ' })).toBe('abc123');
    expect(readImageVersion({ IMAGE_VERSION: '' })).toBeNull();
    expect(readImageVersion({})).toBeNull();
  });
});

describe('readImageFingerprint', () => {
  it('reads the build argument, or null for a local run', () => {
    expect(readImageFingerprint({ IMAGE_FINGERPRINT: ' 6422d04669be ' })).toBe('6422d04669be');
    expect(readImageFingerprint({ IMAGE_FINGERPRINT: '' })).toBeNull();
    expect(readImageFingerprint({})).toBeNull();
  });
});

describe('newerImageThan', () => {
  const latest = { imageVersion: 'e56411b', scraperFingerprint: 'bbbbbbbbbbbb' };

  it("names the newest release when it ships a different image", () => {
    expect(newerImageThan('aaaaaaaaaaaa', latest)).toBe('e56411b');
    expect(newerImageThan('aaaaaaaaaaaa', { ...latest, imageVersion: null })).toBe('unknown');
  });

  it('says nothing when up to date or when it cannot tell', () => {
    expect(newerImageThan('bbbbbbbbbbbb', latest)).toBeUndefined();
    expect(newerImageThan(null, latest)).toBeUndefined();
    expect(newerImageThan('aaaaaaaaaaaa', undefined)).toBeUndefined();
    expect(newerImageThan('aaaaaaaaaaaa', { imageVersion: 'old' })).toBeUndefined();
  });
});

describe('containerStartEvent', () => {
  it('records the version and start time', () => {
    expect(containerStartEvent('abc123', startedAt)).toEqual({
      kind: 'container_start',
      atIso: '2026-12-21T04:00:00.000Z',
      imageVersion: 'abc123',
      ok: true,
      details: {}
    });
  });
});

describe('scrapeStartEvent', () => {
  it('records a running scrape, not ok yet, with the accounts it plans', () => {
    expect(scrapeStartEvent({ imageVersion: 'abc123', startedAt, plannedAccounts: 3, trigger: 'schedule' })).toEqual({
      kind: 'scrape',
      atIso: '2026-12-21T04:00:00.000Z',
      imageVersion: 'abc123',
      ok: false,
      details: {
        startedAtIso: '2026-12-21T04:00:00.000Z',
        durationMs: 0,
        results: {},
        trigger: 'schedule',
        running: true,
        plannedAccounts: 3
      }
    });
  });
});

describe('scrapeEvent', () => {
  it('is ok when every config succeeded', () => {
    const event = scrapeEvent({
      imageVersion: 'abc123',
      startedAt,
      finishedAt,
      results: { isracard_main: okResult },
      trigger: 'manual'
    });
    expect(event).toEqual({
      kind: 'scrape',
      atIso: '2026-12-21T04:02:14.000Z',
      imageVersion: 'abc123',
      ok: true,
      details: {
        startedAtIso: '2026-12-21T04:00:00.000Z',
        durationMs: 134000,
        results: { isracard_main: okResult },
        trigger: 'manual'
      }
    });
  });

  it('is not ok when any config failed', () => {
    const event = scrapeEvent({
      imageVersion: null,
      startedAt,
      finishedAt,
      results: { isracard_main: okResult, max_card: { status: 'error', message: 'Login failed' } },
      trigger: 'http'
    });
    expect(event.ok).toBe(false);
  });

  it('is not ok and keeps the message when the run failed before any config', () => {
    const event = scrapeEvent({ imageVersion: null, startedAt, finishedAt, error: 'Secret not found', trigger: 'http' });
    expect(event).toMatchObject({ ok: false, details: { results: {}, error: 'Secret not found' } });
  });

  it('is ok and names the accounts when every one was skipped as up to date', () => {
    const event = scrapeEvent({ imageVersion: null, startedAt, finishedAt, results: {}, skipped: ['cal'], trigger: 'manual' });
    expect(event).toMatchObject({ ok: true, details: { results: {}, skipped: ['cal'] } });
    expect(scrapeEvent({ imageVersion: null, startedAt, finishedAt, results: { isracard_main: okResult }, trigger: 'http' }).details).not.toHaveProperty('skipped');
  });

  it('names a newer image when there is one, and nothing otherwise', () => {
    const event = scrapeEvent({ imageVersion: null, startedAt, finishedAt, results: { isracard_main: okResult }, trigger: 'http', newerImage: 'e56411b' });
    expect(event.details).toMatchObject({ newerImage: 'e56411b' });
    expect(scrapeEvent({ imageVersion: null, startedAt, finishedAt, results: { isracard_main: okResult }, trigger: 'http' }).details).not.toHaveProperty('newerImage');
  });

  it('is not ok when there were no configs at all', () => {
    expect(scrapeEvent({ imageVersion: null, startedAt, finishedAt, results: {}, trigger: 'http' }).ok).toBe(false);
  });
});
