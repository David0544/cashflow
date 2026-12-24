// The only module that reads and writes the user's language on the server.
import { doc, onSnapshot, type Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  PREFERENCE_FUNCTIONS,
  USER_SETTINGS_COLLECTION,
  type Language,
  type SetLanguageRequest,
  type UserSettingsDoc
} from '../../../functions/src/preferences/api.js';
import { firestore, functions } from '../firebase/app.js';

/** Calls onChange with the user's saved language (undefined: none yet) now and on every change. */
export function watchSavedLanguage(uid: string, onChange: (language: unknown) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(
    doc(firestore, USER_SETTINGS_COLLECTION, uid),
    (snapshot) => onChange((snapshot.data() as UserSettingsDoc | undefined)?.language),
    onError
  );
}

export async function saveLanguage(language: Language): Promise<void> {
  await httpsCallable<SetLanguageRequest, void>(functions, PREFERENCE_FUNCTIONS.setLanguage)({ language });
}
