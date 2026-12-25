import { useEffect, useState } from 'react';
import { describeListenError, type ListenTarget } from '../admin/users-view.js';
import { watchAccounts, watchPending, watchTransactions, watchUpcomingCharges } from './home-service.js';
import {
  chargesByAccount,
  isValidRange,
  rangeBounds,
  startOfDayIso,
  type AccountCharges,
  type DateRange,
  type HomeAccount,
  type HomeTransaction
} from './home-view.js';
import { useT } from '../i18n/LanguageProvider.js';

/**
 * Transactions in the chosen range, all accounts, and each account's next charge and
 * pending total, live. A new range starts a new listener; until it answers,
 * `transactions` is undefined so the screen shows loading.
 */
export function useHomeData(range: DateRange) {
  const errors = useT().errors;
  const [transactions, setTransactions] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>();
  const [upcoming, setUpcoming] = useState<HomeTransaction[]>([]);
  const [pending, setPending] = useState<HomeTransaction[]>([]);
  const [error, setError] = useState<string>();

  const failed = (what: ListenTarget) => (failure: Error) => {
    console.error(`Listener for ${what} failed:`, failure);
    setError(describeListenError(what, failure, errors));
  };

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
      failed('transactions')
    );
  }, [range.from, range.to]);

  useEffect(() => {
    // "From today" is fixed when the tab opens; a page left open past midnight keeps
    // yesterday's charge until reloaded, which is harmless.
    const stops = [
      watchAccounts(setAccounts, failed('accounts')),
      watchUpcomingCharges(startOfDayIso(new Date()), setUpcoming, failed('upcoming')),
      watchPending(setPending, failed('pending'))
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  const charges: Map<string, AccountCharges> = chargesByAccount(upcoming, pending);
  return { transactions, accounts, charges, error };
}
