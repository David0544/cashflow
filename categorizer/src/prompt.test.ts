import { TRANSACTION_CATEGORIES } from '@finance-lab/shared';
import { describe, expect, it } from 'vitest';
import { buildUserPrompt, SYSTEM_PROMPT } from './prompt.js';

describe('SYSTEM_PROMPT', () => {
  it('lists every category id', () => {
    for (const id of TRANSACTION_CATEGORIES) {
      expect(SYSTEM_PROMPT).toContain(`- ${id}: `);
    }
  });
});

describe('buildUserPrompt', () => {
  it('includes each transaction as JSON, Hebrew text unescaped', () => {
    const prompt = buildUserPrompt([
      { id: 'tx1', date: '2026-12-01T00:00:00.000Z', description: 'שופרסל דיל', memo: '', signedAmount: -120.5, currency: 'ILS' }
    ]);
    expect(prompt).toContain('"id": "tx1"');
    expect(prompt).toContain('שופרסל דיל');
    expect(prompt).toContain('-120.5');
  });
});
