import { CATEGORIES } from '../api.js';
import { describe, expect, it } from 'vitest';
import { buildUserPrompt, SYSTEM_PROMPT } from './prompt.js';

describe('SYSTEM_PROMPT', () => {
  it('lists every category id', () => {
    for (const id of CATEGORIES) {
      expect(SYSTEM_PROMPT).toContain(`- ${id}: `);
    }
  });

  it('explains manual-only names', () => {
    expect(SYSTEM_PROMPT).toContain('Set manualOnly to true');
  });
});

describe('buildUserPrompt', () => {
  it('includes each name as JSON, Hebrew text unescaped', () => {
    const prompt = buildUserPrompt([{ id: '1', description: 'שופרסל דיל', memo: '', signedAmount: -120.5, currency: 'ILS' }]);
    expect(prompt).toContain('"id": "1"');
    expect(prompt).toContain('שופרסל דיל');
    expect(prompt).toContain('-120.5');
  });
});
