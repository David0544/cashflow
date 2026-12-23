import { useEffect, useState } from 'react';
import type { Category } from '../../../functions/src/categorization/api.js';
import { currentClassification } from '../../../functions/src/categorization/names.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { watchAccounts, watchAllTransactions } from '../home/home-service.js';
import { isValidRange, monthRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from '../home/home-view.js';
import * as service from './transactions-service.js';
import { describeRun } from './transactions-view.js';

/**
 * The Transactions tab's state: every transaction (a selection can span date ranges),
 * those in the date range, accounts, and the admin's actions. All live: a change arrives
 * through the listeners.
 */
export function useTransactions() {
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const [all, setAll] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    const failed = (what: string) => (failure: Error) => {
      console.error(`${what} listener failed:`, failure);
      setError(describeListenError(what, failure));
    };
    // Categories from earlier designs read as none, so they count as not categorized (ADR-013).
    const onTransactions = (rows: HomeTransaction[]) => setAll(rows.map((tx) => ({ ...tx, classification: currentClassification(tx.classification) })));
    const stops = [watchAllTransactions(onTransactions, failed('the transactions')), watchAccounts(setAccounts, failed('the accounts'))];
    return () => stops.forEach((stop) => stop());
  }, []);

  const { startIso, endIso } = rangeBounds(isValidRange(range) ? range : monthRange(new Date()));

  const setCategory = async (transactionId: string, category: Category) => {
    setSaving((current) => new Set(current).add(transactionId));
    setError(undefined);
    setMessage(undefined);
    try {
      await service.setCategory({ transactionId, category });
    } catch (caught) {
      setError(describeCallError(caught));
    } finally {
      setSaving((current) => {
        const next = new Set(current);
        next.delete(transactionId);
        return next;
      });
    }
  };

  const categorizeSelected = async (resetManual: boolean) => {
    setRunning(true);
    setError(undefined);
    setMessage(undefined);
    try {
      setMessage(describeRun(await service.categorizeSelected({ transactionIds: [...selected], resetManual })));
    } catch (caught) {
      setError(describeCallError(caught));
    } finally {
      setRunning(false);
    }
  };

  return {
    range,
    setRange,
    all,
    transactions: all?.filter((tx) => tx.date >= startIso && tx.date < endIso),
    accounts,
    selected,
    saving,
    running,
    error,
    message,
    select: (ids: readonly string[], on: boolean) =>
      setSelected((current) => {
        const next = new Set(current);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
      }),
    setCategory,
    categorizeSelected
  };
}
