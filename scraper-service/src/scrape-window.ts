const DAY_MS = 24 * 60 * 60 * 1000;

export interface ScrapeWindowConfig {
  // Re-scraped days before the last success: cards post transactions days after their
  // date, and pending ones settle later. Merge writes make the overlap safe to repeat.
  overlapDays: number;
  // Used when an account has never been scraped successfully.
  firstRunLookbackDays: number;
  // Israeli banks and card sites serve roughly a year of history.
  maxLookbackDays: number;
}

export const DEFAULT_SCRAPE_WINDOW: ScrapeWindowConfig = {
  overlapDays: 7,
  firstRunLookbackDays: 60,
  maxLookbackDays: 365
};

const ENV_VARS: Record<keyof ScrapeWindowConfig, string> = {
  overlapDays: 'SCRAPE_OVERLAP_DAYS',
  firstRunLookbackDays: 'SCRAPE_FIRST_RUN_LOOKBACK_DAYS',
  maxLookbackDays: 'SCRAPE_MAX_LOOKBACK_DAYS'
};

// Fails fast on bad values so a misconfigured deploy never starts silently.
export function readScrapeWindowConfig(
  env: Record<string, string | undefined>
): ScrapeWindowConfig {
  const config = { ...DEFAULT_SCRAPE_WINDOW };
  for (const key of Object.keys(ENV_VARS) as (keyof ScrapeWindowConfig)[]) {
    const raw = env[ENV_VARS[key]]?.trim();
    if (!raw) {
      continue;
    }
    const value = Number(raw);
    if (!Number.isInteger(value) || value <= 0) {
      throw new Error(`${ENV_VARS[key]} must be a positive integer, got "${raw}"`);
    }
    config[key] = value;
  }
  if (config.overlapDays > config.maxLookbackDays) {
    throw new Error(`${ENV_VARS.overlapDays} cannot exceed ${ENV_VARS.maxLookbackDays}`);
  }
  return config;
}

export function resolveStartDate(
  lastSuccessAtIso: string | undefined,
  now: Date,
  config: ScrapeWindowConfig
): Date {
  const nowMs = now.getTime();
  const lastSuccessMs = lastSuccessAtIso ? Date.parse(lastSuccessAtIso) : Number.NaN;

  const startMs = Number.isNaN(lastSuccessMs)
    ? nowMs - config.firstRunLookbackDays * DAY_MS
    : // A clock-skewed future timestamp must not shrink the window below the overlap.
      Math.min(lastSuccessMs, nowMs) - config.overlapDays * DAY_MS;

  return new Date(Math.max(startMs, nowMs - config.maxLookbackDays * DAY_MS));
}

/**
 * Where to start, when the admin may have chosen the start date: the chosen one, kept
 * within the maximum lookback and not after now; otherwise the usual one (resolveStartDate).
 * Success is recorded only when the scrape reaches back at least as far as the usual start:
 * from a later date, the days in between were not scraped, and recording would make the
 * next run skip them.
 */
export function chooseStartDate(
  chosen: Date | undefined,
  lastSuccessAtIso: string | undefined,
  now: Date,
  config: ScrapeWindowConfig
): { startDate: Date; recordSuccess: boolean } {
  const usual = resolveStartDate(lastSuccessAtIso, now, config);
  if (!chosen || Number.isNaN(chosen.getTime())) {
    return { startDate: usual, recordSuccess: true };
  }
  const nowMs = now.getTime();
  const startMs = Math.max(Math.min(chosen.getTime(), nowMs), nowMs - config.maxLookbackDays * DAY_MS);
  return { startDate: new Date(startMs), recordSuccess: startMs <= usual.getTime() };
}

/**
 * Earliest date for which a missing pending transaction counts as a miss. Sources filter
 * by whole local days, so a transaction just inside our start may not be returned; the
 * one-day margin keeps cleanup to dates the scrape definitely covered.
 */
export function pendingCleanupFrom(startDate: Date): string {
  return new Date(startDate.getTime() + DAY_MS).toISOString();
}
