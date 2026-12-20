import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFunctions } from 'firebase/functions';
import { readFirebaseConfig } from './config.js';

export const firebaseApp = initializeApp(readFirebaseConfig(import.meta.env));
export const auth = getAuth(firebaseApp);
// Same region as the deployed functions (setGlobalOptions in functions/src/index.ts).
export const functions = getFunctions(firebaseApp, 'me-west1');
