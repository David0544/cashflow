import { useEffect, useState } from 'react';
import type { Category, HistoryChoice } from '../../../functions/src/categorization/api.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { watchAccounts, watchAllTransactions } from '../home/home-service.js';
import { isValidRange, monthRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from '../home/home-view.js';
import { currentClassification } from '../../../functions/src/categorization/names.js';
import * as service from './transactions-service.js';
import { describeRun, type NameMap } from './transactions-view.js';

const plural = (count: number) => `${count} transaction${count === 1 ? '' : 's'}`;

/**
 * The Transactions tab's state: every transaction (the "Ask each time" question counts past
 * ones of a name), those in the date range, accounts, and for admins the name map and
 * the actions. All live: a change arrives through the listeners.
 */
export function useTransactions(isAdmin: boolean) {
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const [all, setAll] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>([]);
  const [names, setNames] = useState<NameMap>({});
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
    // Old rules-era categories read as none, so they count as not categorized (ADR-013).
    const onTransactions = (rows: HomeTransaction[]) => setAll(rows.map((tx) => ({ ...tx, classification: currentClassification(tx.classification) })));
    const stops = [watchAllTransactions(onTransactions, failed('the transactions')), watchAccounts(setAccounts, failed('the accounts'))];
    if (isAdmin) {
      stops.push(service.watchNameMap(setNames, failed('the name map')));
    }
    return () => stops.forEach((stop) => stop());
  }, [isAdmin]);

  const { startIso, endIso } = rangeBounds(isValidRange(range) ? range : monthRange(new Date()));

  /** Runs one row's change, marking the row busy and reporting the result. */
  const onRow = async (transactionId: string, change: () => Promise<{ updated: number }>) => {
    setSaving((current) => new Set(current).add(transactionId));
    setError(undefined);
    setMessage(undefined);
    try {
      const { updated } = await change();
      setMessage(`${plural(updated)} updated.`);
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

  return {
    range,
    setRange,
    all,
    transactions: all?.filter((tx) => tx.date >= startIso && tx.date < endIso),
    accounts,
    names,
    selected,
    saving,
    running,
    error,
    message,
    showError: setError,
    select: (ids: readonly string[], on: boolean) =>
      setSelected((current) => {
        const next = new Set(current);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
      }),
    setCategory: (transactionId: string, category: Category) => onRow(transactionId, () => service.setCategory({ transactionId, category })),
    setAskEachTime: (transactionId: string, askEachTime: boolean, history: HistoryChoice) =>
      onRow(transactionId, () => service.setAskEachTime({ transactionId, askEachTime, history })),
    categorizeSelected: async () => {
      setRunning(true);
      setError(undefined);
      setMessage(undefined);
      try {
        setMessage(describeRun(await service.categorizeSelected([...selected])));
      } catch (caught) {
        setError(describeCallError(caught));
      } finally {
        setRunning(false);
      }
    }
  };
}
