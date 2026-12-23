import { useEffect, useState } from 'react';
import { currentClassification } from '../../../functions/src/categorization/names.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import { watchAllTransactions } from '../home/home-service.js';
import type { HomeTransaction } from '../home/home-view.js';
import { describeEditRules, type NameMap, type RuleEdit } from './rules-view.js';
import * as service from './transactions-service.js';

/**
 * The Rules tab's state (admins only, ADR-015): the name map and every transaction (for
 * each name's counts), both live, the selected names, and saving edits.
 */
export function useRules() {
  const [names, setNames] = useState<NameMap>();
  const [all, setAll] = useState<HomeTransaction[]>();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    const failed = (what: string) => (failure: Error) => {
      console.error(`${what} listener failed:`, failure);
      setError(describeListenError(what, failure));
    };
    // As in the Transactions tab, categories from earlier designs read as none.
    const onTransactions = (rows: HomeTransaction[]) => setAll(rows.map((tx) => ({ ...tx, classification: currentClassification(tx.classification) })));
    const stops = [service.watchNameMap(setNames, failed('the name map')), watchAllTransactions(onTransactions, failed('the transactions'))];
    return () => stops.forEach((stop) => stop());
  }, []);

  const editRules = async (edits: RuleEdit[]) => {
    setSaving(true);
    setError(undefined);
    setMessage(undefined);
    try {
      // No transaction selection here: edits reach future names or all history only.
      setMessage(describeEditRules(await service.editRules({ edits, transactionIds: [] })));
      // A removed name leaves the list, so its selection would linger unseen.
      setSelected(new Set());
    } catch (caught) {
      setError(describeCallError(caught));
    } finally {
      setSaving(false);
    }
  };

  return {
    names,
    all,
    selected,
    saving,
    error,
    message,
    select: (ids: readonly string[], on: boolean) =>
      setSelected((current) => {
        const next = new Set(current);
        ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
        return next;
      }),
    editRules
  };
}
