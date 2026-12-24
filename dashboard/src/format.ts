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
/** A piece of text: plain, or a web address to show as a link. */
export type TextPart = { text: string; url?: true };

/**
 * Splits text into plain parts and http(s) addresses, e.g. the login page in a scraper's
 * error. Punctuation right after an address (a closing quote, a comma, a period) stays
 * text, since it ends the sentence rather than the address.
 */
export function linkParts(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let rest = 0;
  for (const match of text.matchAll(/https?:\/\/[^\s"'<>]+/g)) {
    const url = match[0].replace(/[.,;:!?)\]]+$/, '');
    if (match.index > rest) {
      parts.push({ text: text.slice(rest, match.index) });
    }
    parts.push({ text: url, url: true });
    rest = match.index + url.length;
  }
  if (rest < text.length) {
    parts.push({ text: text.slice(rest) });
  }
  return parts;
}

export function plural(count: number, word: string, many = `${word}s`): string {
  return `${count} ${count === 1 ? word : many}`;
}
