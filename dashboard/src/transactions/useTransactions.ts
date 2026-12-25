import { useEffect, useState } from 'react';
import type { Category } from '../../../functions/src/categorization/api.js';
import { currentClassification } from '../../../functions/src/categorization/names.js';
import { describeCallError, describeListenError, type ListenTarget } from '../admin/users-view.js';
import { watchAccounts, watchAllTransactions } from '../home/home-service.js';
import { categoryLabel, isValidRange, monthRange, rangeBounds, type DateRange, type HomeAccount, type HomeTransaction } from '../home/home-view.js';
import { useT } from '../i18n/LanguageProvider.js';
import { subCategoryLabel } from './categories-view.js';
import { useCategoryList } from './CategoriesProvider.js';
import * as service from './transactions-service.js';
import type { NameMap, RuleEdit } from './rules-view.js';
import { describePartialSave, describeSaved, type FormChanges } from './transaction-edit.js';
import { describeReset, describeRun, describeSetCategory } from './transactions-view.js';

/** A transaction dialog save that failed part-way; its message already says what was saved. */
class PartialSaveError extends Error {}

/** The actions running, on the selected rows or the open transaction; more can be added here. */
export type SelectionAction = 'setCategory' | 'reset' | 'categorize' | 'saveTransaction';

/**
 * The Transactions tab's state: every transaction (a selection can span date ranges),
 * those in the date range, accounts, the name map (admins only: viewers cannot read it),
 * and the admin's actions. All live: a change arrives through the listeners.
 */
export function useTransactions(isAdmin: boolean) {
  const errors = useT().errors;
  const { categories } = useCategoryList();
  const m = useT().transactions;
  const [range, setRange] = useState<DateRange>(() => monthRange(new Date()));
  const [all, setAll] = useState<HomeTransaction[]>();
  const [accounts, setAccounts] = useState<HomeAccount[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  // The action on the selected rows now running, if any; one runs at a time.
  const [busy, setBusy] = useState<SelectionAction>();
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [nameMap, setNameMap] = useState<NameMap>();
  // The transaction open in its dialog; undefined while it is closed.
  const [openTxId, setOpenTxId] = useState<string>();

  useEffect(() => {
    const failed = (what: ListenTarget) => (failure: Error) => {
      console.error(`${what} listener failed:`, failure);
      setError(describeListenError(what, failure, errors));
    };
    // Categories from earlier designs read as none, so they count as not categorized (ADR-013).
    const onTransactions = (rows: HomeTransaction[]) => setAll(rows.map((tx) => ({ ...tx, classification: currentClassification(tx.classification) })));
    const stops = [watchAllTransactions(onTransactions, failed('transactions')), watchAccounts(setAccounts, failed('accounts'))];
    if (isAdmin) {
      stops.push(service.watchNameMap(setNameMap, failed('nameMap')));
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
      setError(caught instanceof PartialSaveError ? caught.message : describeCallError(caught, errors));
    } finally {
      setBusy(undefined);
    }
  };

  const setCategory = (category: Category, subCategory: string | null) =>
    runAction('setCategory', async (transactionIds) => {
      const { updated } = await service.setCategory({ transactionIds, category, subCategory });
      const label = categoryLabel(category, categories);
      return describeSetCategory(updated, subCategory ? `${label} · ${subCategoryLabel(categories, category, subCategory)}` : label, m);
    });

  /**
   * Saves the transaction dialog: the rule first ("+ this transaction" reaches that row
   * only), then the row's own category, so it wins over the rule there, then its note.
   * A failure after a saved part says what was saved.
   */
  const saveTransaction = (save: { ruleEdits: RuleEdit[]; changes: FormChanges }) => {
    const txId = openTxId;
    setOpenTxId(undefined);
    if (txId === undefined) {
      return Promise.resolve();
    }
    const { ruleEdits, changes } = save;
    const steps: { part: string; run: () => Promise<string> }[] = [];
    if (ruleEdits.length > 0) {
      steps.push({
        part: m.parts.rule,
        run: async () => {
          const { updated } = await service.editRules({ edits: ruleEdits, transactionIds: [txId] });
          return m.savedRule(updated);
        }
      });
    }
    const category = changes.category;
    if (category) {
      steps.push({
        part: m.parts.category,
        run: async () => {
          await service.setCategory({ transactionIds: [txId], ...category });
          return m.savedCategory;
        }
      });
    }
    const note = changes.note;
    if (note !== undefined) {
      steps.push({
        part: m.parts.note,
        run: async () => {
          await service.setNote({ transactionIds: [txId], note });
          return note.trim() === '' ? m.removedNote : m.savedNote;
        }
      });
    }
    return runAction(
      'saveTransaction',
      async () => {
        const saved: string[] = [];
        for (const step of steps) {
          try {
            saved.push(await step.run());
          } catch (caught) {
            throw new PartialSaveError(describePartialSave(saved, step.part, describeCallError(caught, errors), m));
          }
        }
        return describeSaved(saved, m);
      },
      [txId]
    );
  };

  const resetCategory = () => runAction('reset', async (transactionIds) => describeReset((await service.resetCategory({ transactionIds })).updated, m));

  const categorizeSelected = (resetManual: boolean) =>
    runAction('categorize', async (transactionIds) => describeRun(await service.categorizeSelected({ transactionIds, resetManual }), m));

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
    openTx: all?.find((tx) => tx.id === openTxId),
    openTransaction: (txId: string) => {
      setError(undefined);
      setMessage(undefined);
      setOpenTxId(txId);
    },
    closeTransaction: () => setOpenTxId(undefined),
    saveTransaction,
    resetCategory,
    categorizeSelected
  };
}
