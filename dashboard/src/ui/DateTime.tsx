import { formatDateTime } from '../format.js';

/**
 * A date and time ("24/12/2026, 18:44") kept in its order inside right-to-left text: on
 * its own, the bidi rules move the comma and swap the date and the time.
 */
export function DateTime({ iso }: { iso: string | null }) {
  return <span className="ltr">{formatDateTime(iso)}</span>;
}
