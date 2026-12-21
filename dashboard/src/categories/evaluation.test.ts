import { describe, expect, it } from 'vitest';
import type { CategoryRule } from '../../../functions/src/categorization/api.js';
import { compileRules } from '../../../functions/src/categorization/rules.js';
import type { HomeTransaction } from '../home/home-view.js';
import { describeScore, evaluate, isDisagreement, labelOf } from './evaluation.js';

function tx(id: string, description: string, labels: { ai?: string; manual?: string } = {}): HomeTransaction {
  return {
    id,
    accountId: 'cal_1',
    companyId: 'visaCal',
    date: '2026-12-03T22:00:00.000Z',
    processedDate: null,
    originalAmount: -10,
    originalCurrency: 'ILS',
    chargedAmount: -10,
    chargedCurrency: 'ILS',
    description,
    memo: '',
    status: 'completed',
    type: 'normal',
    direction: 'debit',
    signedAmount: -10,
    updatedAtIso: 'x',
    ...(labels.ai && { ai: { category: labels.ai, subCategory: '', cadence: 'unknown', confidence: 1, model: 'm', classifiedAtIso: 'x' } }),
    ...(labels.manual && { manual: { category: labels.manual, setBy: 'u', setAtIso: 'x' } })
  } as HomeTransaction;
}

function rule(id: string, pattern: string, category: CategoryRule['category'], enabled = true): CategoryRule {
  return { id, pattern, matchType: 'contains', category, subCategory: null, enabled };
}

const rules = [rule('super', 'שופרסל', 'groceries'), rule('pharm', 'סופר פארם', 'health'), rule('unused', 'zzz', 'other'), rule('off', 'wolt', 'restaurants', false)];

const rows = [
  tx('agree', 'שופרסל דיל', { ai: 'groceries' }),
  tx('ai-differs', 'שופרסל אונליין', { ai: 'shopping' }),
  tx('manual-broken', 'סופר פארם', { ai: 'health', manual: 'shopping' }),
  tx('manual-ok', 'שופרסל', { manual: 'groceries' }),
  tx('uncovered', 'Wolt', { ai: 'restaurants' }),
  tx('unlabeled', 'שופרסל')
];

describe('labelOf', () => {
  it('prefers the manual category over the AI one', () => {
    expect(labelOf(rows[2])).toBe('shopping');
    expect(labelOf(rows[0])).toBe('groceries');
    expect(labelOf(rows[5])).toBeUndefined();
  });
});

describe('evaluate', () => {
  it('scores coverage, manual contradictions, AI agreement, selection and unused rules', () => {
    expect(evaluate(rows, rules, new Set(['ai-differs', 'agree', 'unlabeled']))).toEqual({
      transactions: 6,
      covered: 5,
      manual: { total: 2, broken: 1 },
      ai: { matched: 2, agree: 1 },
      selected: { total: 2, fixed: 1 },
      rules: 3,
      unusedRules: 1
    });
  });
});

describe('isDisagreement', () => {
  it('is true only when a rule matches and differs from the label', () => {
    const compiled = compileRules(rules);
    expect(rows.filter((row) => isDisagreement(row, compiled)).map((row) => row.id)).toEqual(['ai-differs', 'manual-broken']);
  });
});

describe('describeScore', () => {
  it('reads as short parts, with selection only when there was one', () => {
    const parts = describeScore(evaluate(rows, rules, new Set()));
    expect(parts).toEqual(['Manual: 1 broken of 2', 'AI agreement 50% (1/2)', 'Coverage 83% (5/6)', '3 rules, 1 unused']);
  });
});
