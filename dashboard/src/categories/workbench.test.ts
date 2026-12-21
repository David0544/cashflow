import { describe, expect, it } from 'vitest';
import type { CategoryRule } from '../../../functions/src/categorization/api.js';
import type { Score } from './evaluation.js';
import {
  editRules,
  isEdited,
  markApplied,
  MAX_EVALUATIONS,
  openEvaluation,
  parseWorkbench,
  recordEvaluation,
  startFromLive
} from './workbench.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');
const score = { covered: 1 } as Score;

function rule(id: string): CategoryRule {
  return { id, pattern: id, matchType: 'contains', category: 'other', subCategory: null, enabled: true };
}

describe('workbench history', () => {
  const start = startFromLive({ version: 4, rules: [rule('a')] });

  it('starts on the live rules and version', () => {
    expect(start).toEqual({ baseVersion: 4, rules: [rule('a')], evaluations: [], cursor: null });
    expect(isEdited(start)).toBe(true);
  });

  it('records evaluations and moves back and forward, loading their rules', () => {
    let bench = recordEvaluation(start, score, NOW);
    bench = recordEvaluation(editRules(bench, [rule('b')]), score, NOW);
    expect(bench.cursor).toBe(1);
    expect(isEdited(bench)).toBe(false);

    bench = openEvaluation(bench, -1);
    expect(bench.cursor).toBe(0);
    expect(bench.rules).toEqual([rule('a')]);
    expect(openEvaluation(bench, -1)).toBe(bench);

    bench = openEvaluation(bench, +1);
    expect(bench.rules).toEqual([rule('b')]);
  });

  it('appends an evaluation of edited old rules at the end, never overwriting', () => {
    let bench = recordEvaluation(start, score, NOW);
    bench = recordEvaluation(editRules(bench, [rule('b')]), score, NOW);
    bench = editRules(openEvaluation(bench, -1), [rule('c')]);
    expect(isEdited(bench)).toBe(true);
    bench = recordEvaluation(bench, score, NOW);
    expect(bench.evaluations.map((entry) => entry.rules[0].id)).toEqual(['a', 'b', 'c']);
    expect(bench.cursor).toBe(2);
  });

  it(`keeps only the last ${MAX_EVALUATIONS} evaluations`, () => {
    let bench = start;
    for (let i = 0; i < MAX_EVALUATIONS + 3; i++) {
      bench = recordEvaluation(editRules(bench, [rule(`r${i}`)]), score, NOW);
    }
    expect(bench.evaluations).toHaveLength(MAX_EVALUATIONS);
    expect(bench.evaluations[0].rules[0].id).toBe('r3');
    expect(bench.cursor).toBe(MAX_EVALUATIONS - 1);
  });

  it('opens the latest evaluation when stepping back from unevaluated edits', () => {
    const bench = recordEvaluation(start, score, NOW);
    expect(openEvaluation({ ...bench, cursor: null }, -1).cursor).toBe(0);
  });

  it('takes the applied version as the new base', () => {
    expect(markApplied(start, 5).baseVersion).toBe(5);
  });
});

describe('parseWorkbench', () => {
  it('reads a stored workbench and rejects anything else', () => {
    const bench = recordEvaluation(startFromLive({ version: 1, rules: [] }), score, NOW);
    expect(parseWorkbench(JSON.stringify(bench))).toEqual(bench);
    expect(parseWorkbench(null)).toBeNull();
    expect(parseWorkbench('{oops')).toBeNull();
    expect(parseWorkbench(JSON.stringify({ ...bench, cursor: 5 }))).toBeNull();
  });
});
