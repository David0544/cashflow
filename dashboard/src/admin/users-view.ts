// Pure display rules for the Settings tab. No Firebase or React imports; tested in Node.
import type { UserSummary } from '../../../functions/src/users/api.js';
import { en, type Messages } from '../i18n/en.js';

type ErrorMessages = Messages['errors'];

/** What a live read follows, named in the messages (`errors.targets`). */
export type ListenTarget = keyof ErrorMessages['targets'];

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
export function describeCallError(error: unknown, m: ErrorMessages = en.errors): string {
  const { code, message } = (error ?? {}) as { code?: string; message?: string };
  const expected = ['invalid-argument', 'already-exists', 'not-found', 'permission-denied', 'failed-precondition'];
  if (code && message && expected.includes(code.replace(/^functions\//, ''))) {
    return message;
  }
  if (code === 'functions/unauthenticated') {
    return m.sessionEnded;
  }
  // The function ran past its time limit (or the browser stopped waiting).
  if (code === 'functions/deadline-exceeded') {
    return m.tooLong;
  }
  return m.somethingWrong;
}

/**
 * Message for a live Firestore read that stopped. The code (e.g. "permission-denied" when
 * the rules do not allow it) is shown, since the browser console is not always at hand.
 */
export function describeListenError(what: ListenTarget, error: unknown, m: ErrorMessages = en.errors): string {
  const code = (error as { code?: string } | null)?.code;
  return m.couldNotFollow(m.targets[what], code);
}
