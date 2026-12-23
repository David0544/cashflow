// Which build the browser runs: the commit and build time vite.config.ts stamps in.
import { formatDateTime } from './format.js';

/** e.g. "Version 1a2b3c4 · built 23/12/2026, 11:40"; "Development build" under `vite dev`. */
export function describeVersion(env: Record<string, unknown>, timeZone?: string): string {
  const commit = env.VITE_APP_COMMIT;
  const builtAt = env.VITE_APP_BUILT_AT;
  if (typeof commit !== 'string' || typeof builtAt !== 'string' || env.DEV === true) {
    return 'Development build';
  }
  return `Version ${commit} · built ${formatDateTime(builtAt, timeZone)}`;
}

export const appVersion = (): string => describeVersion(import.meta.env);
