// Wrapper for admin-only callable functions: checks the caller, then runs the handler.
import './setup.js';
import { getAuth } from 'firebase-admin/auth';
import { HttpsError, onCall, type CallableOptions, type CallableRequest } from 'firebase-functions/v2/https';
import { assertActiveAdmin, RequestError } from './admin-access.js';

/**
 * Wraps a handler with the admin check and maps RequestError to HttpsError, so callers
 * get the code and message. Returns the caller's uid to the handler. `options` are passed
 * to onCall, e.g. the service account to run as.
 */
export function adminCallable<Res>(
  handler: (data: unknown, callerUid: string) => Promise<Res>,
  options: CallableOptions = {}
) {
  return onCall(options, async (request: CallableRequest<unknown>): Promise<Res> => {
    const callerUid = request.auth?.uid;
    if (!callerUid) {
      throw new HttpsError('unauthenticated', 'Sign in first.');
    }
    try {
      assertActiveAdmin(await getAuth().getUser(callerUid));
      return await handler(request.data, callerUid);
    } catch (error) {
      if (error instanceof RequestError) {
        throw new HttpsError(error.code, error.message);
      }
      throw error;
    }
  });
}
