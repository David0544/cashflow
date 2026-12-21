import { describe, expect, it } from 'vitest';
import type { CategoryRule } from '../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../home/home-view.js';
import { buildAdjustRequest, describeProposal, EXAMPLES_PER_RULE } from './adjust-view.js';

function tx(id: string, description: string, labels: { ai?: string; manual?: string } = {}): HomeTransaction {
  return {
    id,
    description,
    ...(labels.ai && { ai: { category: labels.ai, subCategory: '', cadence: 'unknown', confidence: 1, model: 'm', classifiedAtIso: 'x' } }),
    ...(labels.manual && { manual: { category: labels.manual, setBy: 'u', setAtIso: 'x' } })
  } as HomeTransaction;
}

const rules: CategoryRule[] = [{ id: 'pharm', pattern: 'סופר פארם', matchType: 'contains', category: 'shopping', subCategory: null, enabled: true }];

describe('buildAdjustRequest', () => {
  it('groups checked mismatches by description and label, with the matching rule', () => {
    const all = [
      tx('a', 'סופר פארם רמת גן', { ai: 'shopping', manual: 'health' }),
      tx('b', 'סופר  פארם רמת גן', { ai: 'health' }),
      tx('c', 'וולט', { ai: 'restaurants' }),
      tx('d', 'סופר פארם תא', { ai: 'shopping' }), // rules already right
      tx('e', 'אמזון'), // no label
      tx('f', 'וולט', { ai: 'restaurants' }) // not checked
    ];
    const result = buildAdjustRequest(all, rules, new Set(['a', 'b', 'c', 'd', 'e']));

    expect(result?.mismatched).toBe(3);
    expect(result?.leftOut).toBe(0);
    expect(result?.request.mismatches).toEqual([
      { description: 'סופר פארם רמת גן', label: 'health', labelSource: 'manual', count: 2, ruleId: 'pharm' },
      { description: 'וולט', label: 'restaurants', labelSource: 'ai', count: 1, ruleId: null }
    ]);
    expect(result?.request.rules).toEqual(rules);
  });

  it('adds other labeled descriptions the involved rules match, a few per rule', () => {
    const others = Array.from({ length: EXAMPLES_PER_RULE + 2 }, (_, i) => tx(`o${i}`, `סופר פארם ${i}`, { ai: 'shopping' }));
    const result = buildAdjustRequest([tx('a', 'סופר פארם רמת גן', { manual: 'health' }), ...others, tx('u', 'סופר פארם 9')], rules, new Set(['a']));

    expect(result?.request.examples).toHaveLength(EXAMPLES_PER_RULE);
    expect(result?.request.examples[0]).toEqual({ ruleId: 'pharm', description: 'סופר פארם 0', label: 'shopping' });
  });

  it('returns null when the rules already give every checked label', () => {
    expect(buildAdjustRequest([tx('d', 'סופר פארם', { ai: 'shopping' })], rules, new Set(['d']))).toBeNull();
  });
});

describe('describeProposal', () => {
  it('summarizes the operations and the next step', () => {
    expect(describeProposal({ added: 1, changed: 2, deleted: 0 }, 1, 'gemini')).toBe(
      'gemini proposed 1 added, 2 changed, 0 deleted (1 invalid dropped). Highlighted below; review, edit, then Evaluate.'
    );
    expect(describeProposal({ added: 0, changed: 0, deleted: 0 }, 0, 'gemini')).toMatch(/proposed no rule changes\./);
  });
});
