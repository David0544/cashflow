import { useCallback, useEffect, useState } from 'react';
import type { BankAccountSummary } from '../../../functions/src/bank-accounts/api.js';
import * as service from './bank-accounts-service.js';
import { describeCallError } from './users-view.js';

/**
 * Bank account list and actions for the Admin tab, built like useUsers: every action
 * reloads the list afterwards, and actions resolve to true on success. `reveal` changes
 * nothing, so it skips the reload and resolves to the login, or undefined on failure.
 */
export function useBankAccounts() {
  const [accounts, setAccounts] = useState<BankAccountSummary[]>();
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);

  const run = useCallback(async (action?: () => Promise<unknown>): Promise<boolean> => {
    setPending(true);
    setError(undefined);
    try {
      await action?.();
      setAccounts(await service.fetchBankAccounts());
      return true;
    } catch (caught) {
      setError(describeCallError(caught));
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
      run(() => service.addBankAccount({ id, companyId, credentials })),
    updateLogin: (id: string, credentials: Record<string, string>) =>
      run(() => service.updateBankLogin({ id, credentials })),
    remove: (id: string) => run(() => service.removeBankAccount({ id })),
    reveal: async (id: string): Promise<Record<string, string> | undefined> => {
      setError(undefined);
      try {
        return await service.revealBankLogin({ id });
      } catch (caught) {
        setError(describeCallError(caught));
        return undefined;
      }
    }
  };
}
