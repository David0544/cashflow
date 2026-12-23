// Pure formatting helpers shared by the dashboard's screens.

/** Short date and time, e.g. "20/12/2026, 14:02"; "—" when there is none. */
export function formatDateTime(iso: string | null, timeZone?: string): string {
  if (!iso) {
    return '—';
  }
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone });
}

/** A duration like "2m 14s" or "45s"; "—" when unknown. */
export function formatDuration(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms) || ms < 0) {
    return '—';
  }
  const seconds = Math.round(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`;
}

/** A count with its noun, e.g. "1 name", "3 names". */
export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`;
}
