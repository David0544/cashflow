import { useEffect, useState } from 'react';
import type { Category } from '../../../functions/src/categorization/api.js';
import { currentClassification } from '../../../functions/src/categorization/names.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { watchAccounts, watchAllTransactions } from '../home/home-service.js';
import { categoryLabel, isValidRange, monthRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from '../home/home-view.js';
import { subCategoryLabel } from './categories-view.js';
import { useCategoryList } from './CategoriesProvider.js';
import * as service from './transactions-service.js';
import { describeEditRules, type NameMap, type RuleEdit } from './rules-view.js';
import { describeReset, describeRun, describeSetCategory, describeSetNote } from './transactions-view.js';

/** The actions on the selected rows; more can be added here. */
export type SelectionAction = 'setCategory' | 'editRules' | 'reset' | 'categorize' | 'note';

/**
 * The Transactions tab's state: every transaction (a selection can span date ranges),
 * those in the date range, accounts, and the admin's actions. All live: a change arrives
 * through the listeners.
 */
export function useTransactions() {
  const { categories } = useCategoryList();
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const [all, setAll] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // The action on the selected rows now running, if any; one runs at a time.
  const [busy, setBusy] = useState<SelectionAction>();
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

  // Runs an action on the selected rows; it returns the result line to show.
  const runAction = async (action: SelectionAction, run: (ids: string[]) => Promise<string>) => {
    setBusy(action);
    setError(undefined);
    setMessage(undefined);
    try {
      setMessage(await run([...selected]));
    } catch (caught) {
      setError(describeCallError(caught));
    } finally {
      setBusy(undefined);
    }
  };

  const setCategory = (category: Category, subCategory: string | null) =>
    runAction('setCategory', async (transactionIds) => {
      const { updated } = await service.setCategory({ transactionIds, category, subCategory });
      const label = categoryLabel(category, categories);
      return describeSetCategory(updated, subCategory ? `${label} · ${subCategoryLabel(categories, category, subCategory)}` : label);
    });

  // "Edit rules": the name map, read fresh each time the dialog opens; undefined while closed.
  const [nameMap, setNameMap] = useState<NameMap>();
  const openRules = async () => {
    setError(undefined);
    setMessage(undefined);
    try {
      setNameMap(await service.readNameMap());
    } catch (caught) {
      console.error('Reading the name map failed:', caught);
      setError('Could not read the name map. Try again.');
    }
  };
  const editRules = (edits: RuleEdit[]) => {
    setNameMap(undefined);
    return runAction('editRules', async (transactionIds) => describeEditRules(await service.editRules({ edits, transactionIds })));
  };

  const resetCategory = () => runAction('reset', async (transactionIds) => describeReset((await service.resetCategory({ transactionIds })).updated));

  const setNote = (note: string) =>
    runAction('note', async (transactionIds) => {
      const { updated } = await service.setNote({ transactionIds, note });
      return describeSetNote(updated, note.trim() === '' ? null : note);
    });

  const categorizeSelected = (resetManual: boolean) =>
    runAction('categorize', async (transactionIds) => describeRun(await service.categorizeSelected({ transactionIds, resetManual })));

  return {
    range,
    setRange,
    all,
    transactions: all?.filter((tx) => tx.date >= startIso && tx.date < endIso),
    accounts,
    selected,
    busy,
    error,
    message,
    select: (ids: readonly string[], on: boolean) =>
      setSelected((current) => {
        const next = new Set(current);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
      }),
    setCategory,
    nameMap,
    openRules,
    closeRules: () => setNameMap(undefined),
    editRules,
    resetCategory,
    setNote,
    categorizeSelected
  };
}
