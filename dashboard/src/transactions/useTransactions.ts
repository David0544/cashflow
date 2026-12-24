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
 * those in the date range, accounts, the name map (admins only: viewers cannot read it),
 * and the admin's actions. All live: a change arrives through the listeners.
 */
export function useTransactions(isAdmin: boolean) {
  const { categories } = useCategoryList();
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const [all, setAll] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // The action on the selected rows now running, if any; one runs at a time.
  const [busy, setBusy] = useState<SelectionAction>();
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [nameMap, setNameMap] = useState<NameMap>();
  // The transaction whose name's rule is being edited; undefined while the dialog is closed.
  const [ruleTxId, setRuleTxId] = useState<string>();

  useEffect(() => {
    const failed = (what: string) => (failure: Error) => {
      console.error(`${what} listener failed:`, failure);
      setError(describeListenError(what, failure));
    };
    // Categories from earlier designs read as none, so they count as not categorized (ADR-013).
    const onTransactions = (rows: HomeTransaction[]) => setAll(rows.map((tx) => ({ ...tx, classification: currentClassification(tx.classification) })));
    const stops = [watchAllTransactions(onTransactions, failed('the transactions')), watchAccounts(setAccounts, failed('the accounts'))];
    if (isAdmin) {
      stops.push(service.watchNameMap(setNameMap, failed('the name map')));
    }
    return () => stops.forEach((stop) => stop());
  }, [isAdmin]);

  const { startIso, endIso } = rangeBounds(isValidRange(range) ? range : monthRange(new Date()));

  // Runs an action on the selected rows (or on `ids`); it returns the result line to show.
  const runAction = async (action: SelectionAction, run: (ids: string[]) => Promise<string>, ids: string[] = [...selected]) => {
    setBusy(action);
    setError(undefined);
    setMessage(undefined);
    try {
      setMessage(await run(ids));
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

  // One row's rule: "+ this transaction" in the dialog reaches that row only.
  const editRule = (edits: RuleEdit[]) => {
    const txId = ruleTxId;
    setRuleTxId(undefined);
    if (txId === undefined) {
      return Promise.resolve();
    }
    return runAction('editRules', async (transactionIds) => describeEditRules(await service.editRules({ edits, transactionIds })), [txId]);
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
    setSelected: (next: Set<string>) => setSelected(next),
    select: (ids: readonly string[], on: boolean) =>
      setSelected((current) => {
        const next = new Set(current);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
      }),
    setCategory,
    nameMap,
    ruleTx: all?.find((tx) => tx.id === ruleTxId),
    openRule: (txId: string) => {
      setError(undefined);
      setMessage(undefined);
      setRuleTxId(txId);
    },
    closeRule: () => setRuleTxId(undefined),
    editRule,
    resetCategory,
    setNote,
    categorizeSelected
  };
}
