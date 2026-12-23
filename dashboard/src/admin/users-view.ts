// Pure display rules for the Settings tab. No Firebase or React imports; tested in Node.
import type { UserStatus, UserSummary } from '../../../functions/src/users/api.js';

/** Text shown in the status badge for each account status. */
export const STATUS_LABELS: Record<UserStatus, string> = {
  invited: 'Invited',
  active: 'Active',
  disabled: 'Disabled'
};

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
  // The function ran past its time limit (or the browser stopped waiting).
  if (code === 'functions/deadline-exceeded') {
    return 'It took too long and was stopped. See the System tab, then try again.';
  }
  return 'Something went wrong. Please try again.';
}

/**
 * Message for a live Firestore read that stopped. The code (e.g. "permission-denied" when
 * the rules do not allow it) is shown, since the browser console is not always at hand.
 */
export function describeListenError(what: string, error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  return `Could not follow ${what}${code ? ` (${code})` : ''}. Reload the page.`;
}
