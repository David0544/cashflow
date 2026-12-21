import { useEffect, useState } from 'react';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { watchAccounts, watchAllTransactions } from '../home/home-service.js';
import { isValidRange, monthRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from '../home/home-view.js';
import * as service from './categories-service.js';
import type { Category } from './categories-view.js';

/**
 * The transaction list's state: every transaction (Evaluate scores the whole history) and
 * those in the date range, accounts, the checked rows, rows whose rule result is shown
 * (Categorize by rules), and manual category saves. All live.
 */
export function useCategoryTransactions() {
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const [all, setAll] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [previewed, setPreviewed] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string>();

  useEffect(() => {
    const stops = [
      watchAllTransactions(setAll, (failure) => {
        console.error('Transactions listener failed:', failure);
        setError(describeListenError('the transactions', failure));
      }),
      watchAccounts(setAccounts, (failure) => {
        console.error('Accounts listener failed:', failure);
        setError(describeListenError('the accounts', failure));
      })
    ];
    return () => stops.forEach((stop) => stop());
  }, []);

  const toggle = (set: Set<string>, ids: readonly string[], on: boolean) => {
    const next = new Set(set);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
  };

  const { startIso, endIso } = rangeBounds(isValidRange(range) ? range : monthRange(new Date()));
  const transactions = all?.filter((tx) => tx.date >= startIso && tx.date < endIso);

  return {
    range,
    setRange,
    all,
    transactions,
    accounts,
    selected,
    previewed,
    saving,
    error,
    select: (ids: readonly string[], on: boolean) => setSelected((current) => toggle(current, ids, on)),
    /** Shows the rule result for the checked rows. */
    previewSelected: () => setPreviewed((current) => toggle(current, [...selected], true)),
    setManual: async (transactionId: string, category: Category | null) => {
      setSaving((current) => toggle(current, [transactionId], true));
      setError(undefined);
      try {
        await service.setManualCategory({ transactionId, category });
      } catch (caught) {
        setError(describeCallError(caught));
      } finally {
        setSaving((current) => toggle(current, [transactionId], false));
      }
    }
  };
}
