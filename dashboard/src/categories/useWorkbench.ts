import { useEffect, useState } from 'react';
import { applyOperations, type AppliedOperations } from '../../../functions/src/categorization/adjust.js';
import type { RuleSetDoc } from '../../../functions/src/categorization/api.js';
import { describeCallError, describeListenError } from '../admin/users-view.js';
import type { HomeTransaction } from '../home/home-view.js';
import { buildAdjustRequest, describeProposal } from './adjust-view.js';
import * as service from './categories-service.js';
import { diffRules, newRuleId, type CategoryRule } from './categories-view.js';
import { evaluate } from './evaluation.js';
import { editRules, isEdited, markApplied, openEvaluation, recordEvaluation, startFromLive, type Workbench } from './workbench.js';
import { loadWorkbench, saveWorkbench } from './workbench-storage.js';

/**
 * The Rules section's state (ADR-012): the workbench kept in this browser (rules being
 * edited, their base version, the evaluation history) and the live rules from Firestore.
 * A first visit starts from the live rules. The last Adjust proposal (what to highlight)
 * lives only in memory: it describes the table until the table is replaced.
 */
export function useWorkbench() {
  const [live, setLive] = useState<RuleSetDoc>();
  const [bench, setBench] = useState<Workbench | null>(() => loadWorkbench());
  const [busy, setBusy] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  const [proposal, setProposal] = useState<Omit<AppliedOperations, 'rules'> | null>(null);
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
    adjusting,
    proposal,
    error,
    message,
    edit: (rules: CategoryRule[]) => update((current) => editRules(current, rules)),
    evaluate: (transactions: readonly HomeTransaction[], selected: ReadonlySet<string>) =>
      update((current) => recordEvaluation(current, evaluate(transactions, current.rules, selected), new Date())),
    back: () => {
      setProposal(null);
      update((current) => openEvaluation(current, -1));
    },
    forward: () => {
      setProposal(null);
      update((current) => openEvaluation(current, +1));
    },
    /**
     * Asks the model to fix the checked rows the rules get wrong, and puts its operations
     * straight into the table, highlighted. Evaluate and Apply stay separate steps.
     */
    adjust: async (transactions: readonly HomeTransaction[], selected: ReadonlySet<string>) => {
      if (!bench) {
        return;
      }
      setError(undefined);
      setMessage(undefined);
      const built = buildAdjustRequest(transactions, bench.rules, selected);
      if (!built) {
        setMessage('The rules already give every checked transaction its label (manual, else AI). Nothing to adjust.');
        return;
      }
      setAdjusting(true);
      try {
        const { model, operations, dropped } = await service.proposeRuleChanges(built.request);
        // Applied to the rules sent, so ids in the operations still exist.
        const { rules, ...marks } = applyOperations(built.request.rules, operations, (taken) => newRuleId(taken));
        update((current) => editRules(current, rules));
        setProposal(marks);
        const leftOut = built.leftOut ? ` ${built.leftOut} smaller groups were left out; adjust again after this round.` : '';
        setMessage(describeProposal({ added: marks.added.size, changed: marks.changed.size, deleted: marks.deleted.length }, dropped, model) + leftOut);
      } catch (caught) {
        setError(describeCallError(caught));
      } finally {
        setAdjusting(false);
      }
    },
    /** Replaces the table with the live rules and takes their version as the base; history stays. */
    loadLive: () => {
      if (live) {
        setProposal(null);
        update((current) => startFromLive(live, current.evaluations));
      }
    },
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
        setProposal(null);
        setMessage(`Applied as version ${version}; ${changed} transaction${changed === 1 ? '' : 's'} changed category.`);
      } catch (caught) {
        setError(describeCallError(caught));
      } finally {
        setBusy(false);
      }
    }
  };
}
