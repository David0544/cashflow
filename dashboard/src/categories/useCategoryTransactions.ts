import { useEffect, useState } from 'react';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { watchAccounts, watchAllTransactions } from '../home/home-service.js';
import { isValidRange, monthRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from '../home/home-view.js';
import * as service from './categories-service.js';
import { MAX_AI_TRANSACTIONS } from '../../../functions/src/categorization/api.js';
import { chunk, describeAiRun, type Category } from './categories-view.js';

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
  // While the AI runs: how many of the checked rows are done.
  const [aiProgress, setAiProgress] = useState<{ done: number; total: number }>();
  const [aiMessage, setAiMessage] = useState<string>();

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
    aiProgress,
    aiMessage,
    select: (ids: readonly string[], on: boolean) => setSelected((current) => toggle(current, ids, on)),
    /** Shows the rule result for the checked rows. */
    previewSelected: () => setPreviewed((current) => toggle(current, [...selected], true)),
    /**
     * Sends the checked rows to the model, in parts the function accepts, one after
     * another so progress shows. Answers arrive through the live listener.
     */
    categorizeSelectedWithAi: async () => {
      const ids = [...selected];
      const totals = { model: '', categorized: 0, missing: 0, failed: 0, notFound: 0 };
      setError(undefined);
      setAiMessage(undefined);
      setAiProgress({ done: 0, total: ids.length });
      try {
        for (const part of chunk(ids, MAX_AI_TRANSACTIONS)) {
          const result = await service.categorizeWithAi(part);
          totals.model = result.model;
          totals.categorized += result.categorized;
          totals.missing += result.missingIds.length;
          totals.failed += result.failedIds.length;
          totals.notFound += result.notFoundIds.length;
          setAiProgress((current) => current && { ...current, done: current.done + part.length });
        }
        setAiMessage(describeAiRun(totals));
      } catch (caught) {
        setError(describeCallError(caught));
        if (totals.categorized > 0) {
          setAiMessage(describeAiRun(totals));
        }
      } finally {
        setAiProgress(undefined);
      }
    },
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
