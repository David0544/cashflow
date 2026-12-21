// Keeps the rule workbench in this browser's localStorage (ADR-012: work in progress is
// local; only Apply reaches the server).
import { parseWorkbench, type Workbench } from './workbench.js';

const KEY = 'cashflow.categories.workbench.v1';

export function loadWorkbench(): Workbench | null {
  return parseWorkbench(localStorage.getItem(KEY));
}

/**
 * Saves the workbench. When the browser's quota is full, drops the oldest evaluations
 * until it fits; the rules being edited are always kept.
 */
export function saveWorkbench(workbench: Workbench): void {
  let current = workbench;
  for (;;) {
    try {
      localStorage.setItem(KEY, JSON.stringify(current));
      return;
    } catch (error) {
      if (current.evaluations.length === 0) {
        throw error;
      }
      const cursor = current.cursor === null || current.cursor === 0 ? null : current.cursor - 1;
      current = { ...current, evaluations: current.evaluations.slice(1), cursor };
    }
  }
}
