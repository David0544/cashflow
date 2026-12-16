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
  overlapDays: 14,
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
 * Earliest date for which a missing pending transaction counts as a miss. Sources filter
 * by whole local days, so a transaction just inside our start may not be returned; the
 * one-day margin keeps cleanup to dates the scrape definitely covered.
 */
export function pendingCleanupFrom(startDate: Date): string {
  return new Date(startDate.getTime() + DAY_MS).toISOString();
}
