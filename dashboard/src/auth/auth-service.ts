// The only module that talks to Firebase Auth; UI code goes through it.
import { GoogleAuthProvider, onIdTokenChanged, signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth } from '../firebase/app.js';
import { describeSignInError, toSession, type Session } from './session.js';

/**
 * Calls onChange with the current session now and on every change: sign-in, sign-out and
 * token refresh. Returns a function that stops listening. Uses onIdTokenChanged (not
 * onAuthStateChanged) so a refreshed token with a new role claim updates the session too.
 */
export function watchSession(onChange: (session: Session) => void): () => void {
  return onIdTokenChanged(auth, async (user) => {
    const claims = user ? (await user.getIdTokenResult()).claims : {};
    onChange(toSession(user, claims));
  });
}

/** Resolves to an error message to show, or undefined on success or a closed popup. */
export async function signInWithGoogle(): Promise<string | undefined> {
  try {
    await signInWithPopup(auth, new GoogleAuthProvider());
    return undefined;
  } catch (error) {
    return describeSignInError(error as { code?: string; message?: string });
  }
}

/** Signs out of the dashboard on this browser; watchSession then reports signedOut. */
export function signOut(): Promise<void> {
  return firebaseSignOut(auth);
}
