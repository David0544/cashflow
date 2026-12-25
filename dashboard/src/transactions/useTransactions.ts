import { useEffect, useState } from 'react';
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
import { describeReset, describeRun, describeSetCategory, selectedRows, withNotes, type SelectionAction, type SelectionEdit } from './transactions-view.js';

/** A transaction dialog save that failed part-way; its message already says what was saved. */
class PartialSaveError extends Error {}

export type { SelectionAction };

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

  /** Sets the selection window's category, then its note, on every selected row; a failure after the first says so. */
  const applyToSelection = ({ category, note }: SelectionEdit) =>
    runAction('apply', async (transactionIds) => {
      const lines: string[] = [];
      if (category) {
        const { updated } = await service.setCategory({ transactionIds, ...category });
        const label = categoryLabel(category.category, categories);
        lines.push(describeSetCategory(updated, category.subCategory ? `${label} · ${subCategoryLabel(categories, category.category, category.subCategory)}` : label, m));
      }
      if (note !== undefined) {
        try {
          if (note === '') {
            // Only the rows that have one, so the result line counts the notes removed.
            const ids = withNotes(selectedRows(all ?? [], new Set(transactionIds))).map((tx) => tx.id);
            lines.push(m.notesRemovedDone((await service.setNote({ transactionIds: ids, note })).updated));
          } else {
            lines.push(m.noteDone((await service.setNote({ transactionIds, note })).updated));
          }
        } catch (caught) {
          if (lines.length === 0) {
            throw caught;
          }
          throw new PartialSaveError(describePartialSave([m.parts.category], m.parts.note, describeCallError(caught, errors), m));
        }
      }
      return lines.join(' ');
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

  // Reset and Categorize act on the selected rows, or on `ids`: the open transaction's dialog passes its own.
  const resetCategory = (ids?: string[]) =>
    runAction('reset', async (transactionIds) => describeReset((await service.resetCategory({ transactionIds })).updated, m), ids);

  const categorizeSelected = (resetManual: boolean, ids?: string[]) =>
    runAction('categorize', async (transactionIds) => describeRun(await service.categorizeSelected({ transactionIds, resetManual }), m), ids);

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
    applyToSelection,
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
