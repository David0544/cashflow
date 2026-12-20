// Pure display rules for the Admin tab. No Firebase or React imports; tested in Node.
import type { UserStatus, UserSummary } from '../../../functions/src/users/api.js';

/** Text shown in the status badge for each account status. */
export const STATUS_LABELS: Record<UserStatus, string> = {
  invited: 'Invited',
  active: 'Active',
  disabled: 'Disabled'
};

/** Short date and time, e.g. "20/12/2026, 14:02"; "—" when there is none. */
export function formatDateTime(iso: string | null, timeZone?: string): string {
  if (!iso) {
    return '—';
  }
  return new Date(iso).toLocaleString('en-GB', { dateStyle: 'short', timeStyle: 'short', timeZone });
}

/**
 * Whether the current admin may change this row. The functions refuse changes to your
 * own account; hiding the controls here only avoids a pointless error.
 */
export function canManage(user: UserSummary, currentUid: string): boolean {
  return user.uid !== currentUid;
}

/**
 * Message for a failed call. Errors the functions raise on purpose (code
 * "functions/<code>") carry a message meant for the user; anything else is unexpected.
 */
export function describeCallError(error: unknown): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  const expected = ['invalid-argument', 'already-exists', 'not-found', 'permission-denied', 'failed-precondition'];
  if (code && message && expected.includes(code.replace(/^functions\//, ''))) {
    return message;
  }
  if (code === 'functions/unauthenticated') {
    return 'Your session has ended. Sign in again.';
  }
  return 'Something went wrong. Please try again.';
}
