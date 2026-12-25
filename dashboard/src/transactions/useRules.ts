import { useEffect, useState } from 'react';
import { currentClassification } from '../../../functions/src/categorization/names.js';
import { describeCallError, describeListenError, type ListenTarget } from '../admin/users-view.js';
import { watchAllTransactions } from '../home/home-service.js';
import type { HomeTransaction } from '../home/home-view.js';
import { useT } from '../i18n/LanguageProvider.js';
import { describeEditRules, type NameMap, type RuleEdit } from './rules-view.js';
import * as service from './transactions-service.js';

/**
 * The Rules tab's state (admins only, ADR-015): the name map and every transaction (for
 * each name's counts), both live, and saving one name's edit.
 */
export function useRules() {
  const errors = useT().errors;
  const m = useT().rules;
  const [names, setNames] = useState<NameMap>();
  const [all, setAll] = useState<HomeTransaction[]>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    const failed = (what: ListenTarget) => (failure: Error) => {
      console.error(`${what} listener failed:`, failure);
      setError(describeListenError(what, failure, errors));
    };
    // As in the Transactions tab, categories from earlier designs read as none.
    const onTransactions = (rows: HomeTransaction[]) => setAll(rows.map((tx) => ({ ...tx, classification: currentClassification(tx.classification) })));
    const stops = [service.watchNameMap(setNames, failed('nameMap')), watchAllTransactions(onTransactions, failed('transactions'))];
    return () => stops.forEach((stop) => stop());
  }, []);

  const editRules = async (edits: RuleEdit[]) => {
    setSaving(true);
    setError(undefined);
    setMessage(undefined);
    try {
      // No transaction selection here: edits reach future names or all history only.
      setMessage(describeEditRules(await service.editRules({ edits, transactionIds: [] }), m));
    } catch (caught) {
      setError(describeCallError(caught, errors));
    } finally {
      setSaving(false);
    }
  };

  return {
    names,
    all,
    saving,
    error,
    message,
    editRules
  };
}
