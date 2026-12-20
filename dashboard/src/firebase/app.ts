// Creates the Firebase app once and the clients the rest of the dashboard uses.
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFunctions } from 'firebase/functions';
import { readFirebaseConfig } from './config.js';

export const firebaseApp = initializeApp(readFirebaseConfig(import.meta.env));
/** Firebase Auth client: sign-in, sign-out and the current user's token. */
export const auth = getAuth(firebaseApp);
/** Cloud Functions client. Same region as the deployed functions (functions/src/setup.ts). */
export const functions = getFunctions(firebaseApp, 'me-west1');
