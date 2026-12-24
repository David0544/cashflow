import { describe, expect, it } from 'vitest';
import {
  chooseStartDate,
  DEFAULT_SCRAPE_WINDOW,
  pendingCleanupFrom,
  readScrapeWindowConfig,
  resolveStartDate
} from './scrape-window.js';

const NOW = new Date('2026-12-16T06:00:00.000Z');

describe('resolveStartDate', () => {
  it('starts the overlap period before the last successful run', () => {
    const start = resolveStartDate('2026-12-13T06:00:00.000Z', NOW, DEFAULT_SCRAPE_WINDOW);

    expect(start.toISOString()).toBe('2026-12-06T06:00:00.000Z');
  });

  it('uses the first-run lookback when the account was never scraped', () => {
    const start = resolveStartDate(undefined, NOW, DEFAULT_SCRAPE_WINDOW);

    expect(start.toISOString()).toBe('2026-10-17T06:00:00.000Z');
  });

  it('treats an unparseable stored date like a first run', () => {
    const start = resolveStartDate('garbage', NOW, DEFAULT_SCRAPE_WINDOW);

    expect(start.toISOString()).toBe('2026-10-17T06:00:00.000Z');
  });

  it('caps the window at the maximum lookback after a long outage', () => {
    const start = resolveStartDate('2024-01-01T00:00:00.000Z', NOW, DEFAULT_SCRAPE_WINDOW);

    expect(start.toISOString()).toBe('2025-12-16T06:00:00.000Z');
  });

  it('never shrinks the window below the overlap for a future timestamp', () => {
    const start = resolveStartDate('2027-03-01T00:00:00.000Z', NOW, DEFAULT_SCRAPE_WINDOW);

    expect(start.toISOString()).toBe('2026-12-09T06:00:00.000Z');
  });
});

describe('chooseStartDate', () => {
  const last = '2026-12-13T06:00:00.000Z';

  it('uses the usual start when none was chosen', () => {
    expect(chooseStartDate(undefined, last, NOW, DEFAULT_SCRAPE_WINDOW)).toEqual({
      startDate: new Date('2026-12-06T06:00:00.000Z'),
      recordSuccess: true
    });
  });

  it('starts from an earlier chosen date and records success', () => {
    expect(chooseStartDate(new Date('2026-11-01T00:00:00.000Z'), last, NOW, DEFAULT_SCRAPE_WINDOW)).toEqual({
      startDate: new Date('2026-11-01T00:00:00.000Z'),
      recordSuccess: true
    });
  });

  it('starts from a later chosen date without recording success, so the gap is scraped next time', () => {
    expect(chooseStartDate(new Date('2026-12-15T00:00:00.000Z'), last, NOW, DEFAULT_SCRAPE_WINDOW)).toEqual({
      startDate: new Date('2026-12-15T00:00:00.000Z'),
      recordSuccess: false
    });
  });

  it('keeps a chosen date within the maximum lookback and not after now', () => {
    expect(chooseStartDate(new Date('2024-01-01T00:00:00.000Z'), undefined, NOW, DEFAULT_SCRAPE_WINDOW).startDate).toEqual(
      new Date('2025-12-16T06:00:00.000Z')
    );
    expect(chooseStartDate(new Date('2027-01-01T00:00:00.000Z'), undefined, NOW, DEFAULT_SCRAPE_WINDOW).startDate).toEqual(NOW);
  });
});

describe('readScrapeWindowConfig', () => {
  it('returns defaults when nothing is set', () => {
    expect(readScrapeWindowConfig({})).toEqual(DEFAULT_SCRAPE_WINDOW);
  });

  it('reads overrides from env vars', () => {
    expect(
      readScrapeWindowConfig({ SCRAPE_OVERLAP_DAYS: '10', SCRAPE_FIRST_RUN_LOOKBACK_DAYS: ' 90 ' })
    ).toEqual({ ...DEFAULT_SCRAPE_WINDOW, overlapDays: 10, firstRunLookbackDays: 90 });
  });

  it('rejects non-positive, fractional, and inconsistent values', () => {
    expect(() => readScrapeWindowConfig({ SCRAPE_OVERLAP_DAYS: '0' })).toThrow('positive integer');
    expect(() => readScrapeWindowConfig({ SCRAPE_OVERLAP_DAYS: '1.5' })).toThrow('positive integer');
    expect(() => readScrapeWindowConfig({ SCRAPE_MAX_LOOKBACK_DAYS: 'abc' })).toThrow(
      'positive integer'
    );
    expect(() =>
      readScrapeWindowConfig({ SCRAPE_OVERLAP_DAYS: '30', SCRAPE_MAX_LOOKBACK_DAYS: '20' })
    ).toThrow('cannot exceed');
  });
});

describe('pendingCleanupFrom', () => {
  it('starts one day after the scrape start date', () => {
    expect(pendingCleanupFrom(new Date('2026-12-02T06:00:00.000Z'))).toBe(
      '2026-12-03T06:00:00.000Z'
    );
  });
});
