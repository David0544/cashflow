// Pure rules for naming scraped accounts: request parsing. No Firebase imports; tested in
// logic.test.ts.
import { RequestError } from '../admin-access.js';
import { DISPLAY_NAME_MAX } from './api.js';

/** Validates a renameAccount request; an empty name becomes null (clear the name). */
export function parseRenameAccount(data: unknown): { accountId: string; displayName: string | null } {
  const { accountId, displayName } = (data ?? {}) as { accountId?: unknown; displayName?: unknown };
  // Firestore ids cannot contain '/', and one would address a different document.
  if (typeof accountId !== 'string' || accountId === '' || accountId.length > 200 || accountId.includes('/')) {
    throw new RequestError('invalid-argument', 'accountId is not a valid account.');
  }
  if (typeof displayName !== 'string') {
    throw new RequestError('invalid-argument', 'displayName must be text.');
  }
  const name = displayName.trim().replace(/\s+/g, ' ');
  if (name.length > DISPLAY_NAME_MAX) {
    throw new RequestError('invalid-argument', `A name can be at most ${DISPLAY_NAME_MAX} characters.`);
  }
  return { accountId, displayName: name === '' ? null : name };
}
