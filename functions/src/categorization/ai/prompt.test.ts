import { CATEGORIES } from '../api.js';
import { describe, expect, it } from 'vitest';
import { buildSystemPrompt, buildUserPrompt, DEFAULT_PROMPT_CATEGORIES } from './prompt.js';

describe('buildSystemPrompt', () => {
  const prompt = buildSystemPrompt(DEFAULT_PROMPT_CATEGORIES);

  it('lists every category id', () => {
    for (const id of CATEGORIES) {
      expect(prompt).toContain(`- ${id}: `);
    }
  });

  it('explains ask-each-time names', () => {
    expect(prompt).toContain('Set askEachTime to true');
  });

  it("lists each category's sub-categories, or says it has none", () => {
    const listed = buildSystemPrompt([
      { id: 'groceries', description: 'food', subCategories: ['Bakery', 'Supermarket'] },
      { id: 'other', description: 'rest', subCategories: [] }
    ]);
    expect(listed).toContain('- groceries: food\n  Sub-categories: "Bakery", "Supermarket"');
    expect(listed).toContain('- other: rest\n  Sub-categories: none (use null)');
    expect(listed).toContain('Never invent one');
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
