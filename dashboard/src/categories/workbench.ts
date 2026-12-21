// The rule workbench (ADR-012): the rules being edited, the live version they started
// from, and the history of evaluations. It lives in the admin's browser; only Apply sends
// rules to the server. Pure state changes; storage is in workbench-storage.ts.
import type { CategoryRule } from '../../../functions/src/categorization/api.js';
import type { Score } from './evaluation.js';

/** One evaluation: the rules evaluated and their score. Details are recomputed on demand. */
export interface Evaluation {
  rules: CategoryRule[];
  score: Score;
  atIso: string;
  /** The live version the rules were based on. */
  baseVersion: number;
}

export interface Workbench {
  /** The live version this work started from; Apply is refused if live has moved on. */
  baseVersion: number;
  /** What the Rules table shows and edits. */
  rules: CategoryRule[];
  /** Oldest first, at most MAX_EVALUATIONS. */
  evaluations: Evaluation[];
  /** The evaluation last opened or recorded; null before the first. */
  cursor: number | null;
}

/** Old evaluations beyond this are dropped, so browser storage cannot fill up. */
export const MAX_EVALUATIONS = 30;

/** A fresh workbench on the live rules. */
export function startFromLive(live: { version: number; rules: CategoryRule[] }, history: Evaluation[] = []): Workbench {
  return { baseVersion: live.version, rules: live.rules, evaluations: history, cursor: null };
}

export function editRules(workbench: Workbench, rules: CategoryRule[]): Workbench {
  return { ...workbench, rules };
}

/** Records an evaluation of the current rules at the end of the history. */
export function recordEvaluation(workbench: Workbench, score: Score, now: Date): Workbench {
  const evaluation: Evaluation = { rules: workbench.rules, score, atIso: now.toISOString(), baseVersion: workbench.baseVersion };
  const evaluations = [...workbench.evaluations, evaluation].slice(-MAX_EVALUATIONS);
  return { ...workbench, evaluations, cursor: evaluations.length - 1 };
}

/**
 * Opens the evaluation `delta` steps from the current one (-1 back, +1 forward) and loads
 * its rules into the table. Unchanged when there is nowhere to go.
 */
export function openEvaluation(workbench: Workbench, delta: number): Workbench {
  const { evaluations, cursor } = workbench;
  if (evaluations.length === 0) {
    return workbench;
  }
  const from = cursor ?? evaluations.length;
  const index = Math.min(Math.max(from + delta, 0), evaluations.length - 1);
  return index === cursor ? workbench : { ...workbench, cursor: index, rules: evaluations[index].rules };
}

/** After a successful Apply: the applied rules are now the base. */
export function markApplied(workbench: Workbench, version: number): Workbench {
  return { ...workbench, baseVersion: version };
}

/** Whether the table holds edits not yet evaluated (or no evaluation was opened). */
export function isEdited(workbench: Workbench): boolean {
  const opened = workbench.cursor === null ? undefined : workbench.evaluations[workbench.cursor];
  return !opened || JSON.stringify(opened.rules) !== JSON.stringify(workbench.rules);
}

/** Parses a stored workbench; null when it is missing or not in the expected shape. */
export function parseWorkbench(json: string | null): Workbench | null {
  if (!json) {
    return null;
  }
  try {
    const value = JSON.parse(json) as Partial<Workbench>;
    const valid =
      typeof value.baseVersion === 'number' &&
      Array.isArray(value.rules) &&
      Array.isArray(value.evaluations) &&
      (value.cursor === null || (typeof value.cursor === 'number' && value.cursor >= 0 && value.cursor < value.evaluations.length));
    return valid ? (value as Workbench) : null;
  } catch {
    return null;
  }
}
