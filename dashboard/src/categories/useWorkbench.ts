import { useEffect, useState } from 'react';
import type { RuleSetDoc } from '../../../functions/src/categorization/api.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import type { HomeTransaction } from '../home/home-view.js';
import * as service from './categories-service.js';
import { diffRules, type CategoryRule } from './categories-view.js';
import { evaluate } from './evaluation.js';
import { editRules, isEdited, markApplied, openEvaluation, recordEvaluation, startFromLive, type Workbench } from './workbench.js';
import { loadWorkbench, saveWorkbench } from './workbench-storage.js';

/**
 * The Rules section's state (ADR-012): the workbench kept in this browser (rules being
 * edited, their base version, the evaluation history) and the live rules from Firestore.
 * A first visit starts from the live rules.
 */
export function useWorkbench() {
  const [live, setLive] = useState<RuleSetDoc>();
  const [bench, setBench] = useState<Workbench | null>(() => loadWorkbench());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [message, setMessage] = useState<string>();

  useEffect(
    () =>
      service.watchLiveRules(setLive, (failure) => {
        console.error('Live rules listener failed:', failure);
        setError(describeListenError('the rules', failure));
      }),
    []
  );

  useEffect(() => {
    if (!bench && live) {
      setBench(startFromLive(live));
    }
  }, [bench, live]);

  useEffect(() => {
    if (bench) {
      try {
        saveWorkbench(bench);
      } catch {
        setError('Could not keep the rules in this browser (storage full). Apply or delete old evaluations.');
      }
    }
  }, [bench]);

  const update = (change: (current: Workbench) => Workbench) => setBench((current) => (current ? change(current) : current));

  return {
    loaded: bench !== null && live !== undefined,
    rules: bench?.rules ?? [],
    baseVersion: bench?.baseVersion ?? 0,
    liveVersion: live?.version ?? 0,
    /** Someone applied rules after this work started; Apply would be refused. */
    liveMoved: bench !== null && live !== undefined && live.version !== bench.baseVersion,
    /** What Apply would publish compared with the live set. */
    pendingChanges: diffRules(live?.rules ?? [], bench?.rules ?? []),
    evaluations: bench?.evaluations ?? [],
    cursor: bench?.cursor ?? null,
    edited: bench ? isEdited(bench) : false,
    busy,
    error,
    message,
    edit: (rules: CategoryRule[]) => update((current) => editRules(current, rules)),
    evaluate: (transactions: readonly HomeTransaction[], selected: ReadonlySet<string>) =>
      update((current) => recordEvaluation(current, evaluate(transactions, current.rules, selected), new Date())),
    back: () => update((current) => openEvaluation(current, -1)),
    forward: () => update((current) => openEvaluation(current, +1)),
    /** Replaces the table with the live rules and takes their version as the base; history stays. */
    loadLive: () => live && update((current) => startFromLive(live, current.evaluations)),
    apply: async () => {
      if (!bench) {
        return;
      }
      setBusy(true);
      setError(undefined);
      setMessage(undefined);
      try {
        const { version, changed } = await service.applyRules({ rules: bench.rules, baseVersion: bench.baseVersion });
        update((current) => markApplied(current, version));
        setMessage(`Applied as version ${version}; ${changed} transaction${changed === 1 ? '' : 's'} changed category.`);
      } catch (caught) {
        setError(describeCallError(caught));
      } finally {
        setBusy(false);
      }
    }
  };
}
