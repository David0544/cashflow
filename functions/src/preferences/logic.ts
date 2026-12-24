// Pure rules for per-user preferences: request parsing and the caller check. No Firebase
// imports; tested in logic.test.ts.
import { RequestError } from '../admin-access.js';
import { ROLES } from '../users/api.js';
import { LANGUAGES, type Language } from './api.js';

/** Validates a setLanguage request. */
export function parseSetLanguage(data: unknown): Language {
  const { language } = (data ?? {}) as Record<string, unknown>;
  if (!(LANGUAGES as readonly unknown[]).includes(language)) {
    throw new RequestError('invalid-argument', `The language is one of: ${LANGUAGES.join(', ')}.`);
  }
  return language as Language;
}

/**
 * Throws unless the token carries a role: viewers set their own language too. The token's
 * copy of the claim is enough here, since the call only touches the caller's own settings.
 */
export function assertHasRole(claims: Record<string, unknown> | undefined): void {
  if (!(ROLES as readonly unknown[]).includes(claims?.role)) {
    throw new RequestError('permission-denied', 'This account has no access to Cashflow.');
  }
}
