import { useCallback, useEffect, useState } from 'react';
import { signInWithGoogle, signOut, watchSession } from './auth-service.js';
import type { Session } from './session.js';

export function useSession() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [signInError, setSignInError] = useState<string>();

  useEffect(() => watchSession(setSession), []);

  const signIn = useCallback(async () => {
    setSignInError(undefined);
    setSignInError(await signInWithGoogle());
  }, []);

  return { session, signInError, signIn, signOut };
}
