import { useCallback, useEffect, useState } from 'react';
import { signInWithGoogle, signOut, watchSession } from './auth-service.js';
import type { Session, SignInProblem } from './session.js';

/**
 * React side of auth-service.ts: the current session, the last sign-in error, and the
 * sign-in and sign-out actions. Starts as 'loading' until Firebase reports the session.
 */
export function useSession() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [signInError, setSignInError] = useState<SignInProblem>();

  useEffect(() => watchSession(setSession), []);

  const signIn = useCallback(async () => {
    setSignInError(undefined);
    setSignInError(await signInWithGoogle());
  }, []);

  return { session, signInError, signIn, signOut };
}
