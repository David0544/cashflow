import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { readFirebaseConfig } from './config.js';

export const firebaseApp = initializeApp(readFirebaseConfig(import.meta.env));
export const auth = getAuth(firebaseApp);
