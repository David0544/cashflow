import { useCallback, useEffect, useState } from 'react';
import type { CredentialSummary } from '../../../functions/src/credentials/api.js';
import * as service from './credentials-service.js';
import { describeCallError } from './users-view.js';
import { useT } from '../i18n/LanguageProvider.js';

/**
 * Account credential list and actions for the Settings tab, built like useUsers: every action
 * reloads the list afterwards, and actions resolve to true on success. `reveal` changes
 * nothing, so it skips the reload and resolves to the login, or undefined on failure.
 */
export function useCredentials() {
  const errors = useT().errors;
  const [accounts, setAccounts] = useState<CredentialSummary[]>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const run = useCallback(async (action?: () => Promise<unknown>): Promise<boolean> => {
    setPending(true);
    setError(undefined);
    try {
      await action?.();
      setAccounts(await service.fetchCredentials());
      return true;
    } catch (caught) {
      setError(describeCallError(caught, errors));
      return false;
    } finally {
      setPending(false);
    }
  }, []);

  useEffect(() => {
    void run();
  }, [run]);

  return {
    accounts,
    error,
    pending,
    refresh: () => run(),
    add: (id: string, companyId: string, credentials: Record<string, string>) =>
      run(() => service.addCredential({ id, companyId, credentials })),
    updateLogin: (id: string, credentials: Record<string, string>) =>
      run(() => service.updateCredential({ id, credentials })),
    remove: (id: string) => run(() => service.removeCredential({ id })),
    reveal: async (id: string): Promise<Record<string, string> | undefined> => {
      setError(undefined);
      try {
        return await service.revealCredential({ id });
      } catch (caught) {
        setError(describeCallError(caught, errors));
        return undefined;
      }
    }
  };
}
