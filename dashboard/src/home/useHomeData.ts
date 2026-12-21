import { useEffect, useState } from 'react';
import { describeListenError } from '../admin/users-view.js';
import { watchAccounts, watchTransactions } from './home-service.js';
import { isValidRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from './home-view.js';

/**
 * Transactions in the chosen range and all accounts, live. A new range starts a new
 * listener; until it answers, `transactions` is undefined so the screen shows loading.
 */
export function useHomeData(range: DateRange) {
  const [transactions, setTransactions] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!isValidRange(range)) {
      return;
    }
    setTransactions(undefined);
    const { startIso, endIso } = rangeBounds(range);
    return watchTransactions(
      startIso,
      endIso,
      (rows) => {
        setTransactions(rows);
        setError(undefined);
      },
      (failure) => {
        console.error('Transactions listener failed:', failure);
        setError(describeListenError('the transactions', failure));
      }
    );
  }, [range.from, range.to]);

  useEffect(
    () =>
      watchAccounts(setAccounts, (failure) => {
        console.error('Accounts listener failed:', failure);
        setError(describeListenError('the accounts', failure));
      }),
    []
  );

  return { transactions, accounts, error };
}
