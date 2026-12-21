import { z } from 'genkit';

// One flat operation shape: simpler for the model to fill than a union. The code checks
// each one against the rule table afterwards (adjust.ts, normalizeOperations).
export const ModelRuleOperationSchema = z.object({
  action: z.enum(['add', 'change', 'delete']),
  ruleId: z.string().nullable().describe('For change and delete: the id of an existing rule, copied exactly. Null for add.'),
  pattern: z.string().nullable().describe('For add, or change of the pattern. Null to keep it.'),
  matchType: z.enum(['exact', 'contains', 'regex']).nullable().describe('Null to keep it (add: contains).'),
  category: z.string().nullable().describe('A category id from the list. Null to keep it.'),
  subCategory: z.string().nullable().describe('Short English label, or null (for change: null keeps it).'),
  reason: z.string().describe('One short sentence: why this change fixes the mismatches without breaking examples.')
});

export const AdjustModelOutputSchema = z.object({
  operations: z.array(ModelRuleOperationSchema)
});
