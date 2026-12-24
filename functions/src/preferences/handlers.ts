// Per-user preferences. Unlike the admin-only functions, any signed-in user with a role
// may call these, and each call touches only the caller's own `user_settings` document.
import '../setup.js';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { RequestError } from '../admin-access.js';
import { USER_SETTINGS_COLLECTION, type UserSettingsDoc } from './api.js';
import { assertHasRole, parseSetLanguage } from './logic.js';

/** Saves the caller's dashboard language. */
export const setLanguage = onCall(async (request): Promise<void> => {
  const uid = request.auth?.uid;
  if (!uid) {
    throw new HttpsError('unauthenticated', 'Sign in first.');
  }
  try {
    assertHasRole(request.auth?.token);
    const language = parseSetLanguage(request.data);
    await getFirestore().collection(USER_SETTINGS_COLLECTION).doc(uid).set({ language } satisfies UserSettingsDoc, { merge: true });
  } catch (error) {
    if (error instanceof RequestError) {
      throw new HttpsError(error.code, error.message);
    }
    throw error;
  }
});
