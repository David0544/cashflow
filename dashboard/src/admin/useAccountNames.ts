import { useEffect, useState } from 'react';
import { watchAccounts } from '../home/home-service.js';
import { sortAccounts, type HomeAccount } from '../home/home-view.js';
import { renameAccount } from './account-names-service.js';
import { describeCallError, describeListenError } from './users-view.js';
import { useT } from '../i18n/LanguageProvider.js';

/**
 * Scraped accounts and cards for the Settings tab's Cards section, live: a rename shows as
 * soon as the function has written it, with no reload. `rename` resolves to true on success.
 */
export function useAccountNames() {
  const errors = useT().errors;
  const [accounts, setAccounts] = useState<HomeAccount[]>();
  const [error, setError] = useState<string>();
  const [savingId, setSavingId] = useState<string>();

  useEffect(
    () =>
      watchAccounts(
        (rows) => setAccounts(sortAccounts(rows)),
        (failure) => {
          console.error('Accounts listener failed:', failure);
          setError(describeListenError('accounts', failure, errors));
        }
      ),
    []
  );

  return {
    accounts,
    error,
    savingId,
    rename: async (accountId: string, displayName: string): Promise<boolean> => {
      setSavingId(accountId);
      setError(undefined);
      try {
        await renameAccount({ accountId, displayName });
        return true;
      } catch (caught) {
        setError(describeCallError(caught, errors));
        return false;
      } finally {
        setSavingId(undefined);
      }
    }
  };
}
