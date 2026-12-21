// Contract of categorization (ADR-012), shared with the dashboard (dashboard/src imports
// it). Kept free of imports so either side can compile it. Functions cannot import the
// shared package, so CATEGORIES mirrors shared/src/categories.ts; a test there fails when
// the two drift apart.

/** Stable category ids stored in Firestore. Add new ones; renaming orphans stored data. */
export const CATEGORIES = [
  'groceries',
  'restaurants',
  'transport',
  'housing',
  'health',
  'shopping',
  'subscriptions',
  'travel',
  'kids_education',
  'insurance_fees',
  'transfers_cash',
  'income',
  'other'
] as const;

export type Category = (typeof CATEGORIES)[number];

export const MATCH_TYPES = ['exact', 'contains', 'regex'] as const;
export type MatchType = (typeof MATCH_TYPES)[number];

/** One rule, matched against a transaction's normalized description. */
export interface CategoryRule {
  /** Stable id, so a classification can name the rule that made it. */
  id: string;
  pattern: string;
  matchType: MatchType;
  category: Category;
  subCategory: string | null;
  enabled: boolean;
}

/**
 * `rule_sets/live`: the rules classifications use. Work in progress lives in the admin's
 * browser (ADR-012) and reaches Firestore only through applyRules.
 */
export interface RuleSetDoc {
  /** 1 at the first Apply; no document means no rules (version 0). */
  version: number;
  rules: CategoryRule[];
  updatedAtIso: string;
  /** Uid of the admin who applied it. */
  updatedBy: string | null;
}

export const RULE_SETS_COLLECTION = 'rule_sets';
export const LIVE_RULE_SET = 'live';
/** `rule_set_versions/{version}`: a copy of every applied set, for rollback and audit. */
export const RULE_SET_VERSIONS_COLLECTION = 'rule_set_versions';

/** Limits that keep a rule set well inside one Firestore document. */
export const MAX_RULES = 1000;
export const MAX_PATTERN_LENGTH = 200;
export const MAX_SUBCATEGORY_LENGTH = 40;

/** An admin's category for one transaction; wins over rules and AI. */
export interface ManualCategory {
  category: Category;
  setBy: string;
  setAtIso: string;
}

export type ClassificationSource = 'manual' | 'rule' | 'ai';

/**
 * The category the dashboard shows, derived by precedence manual > rule > AI. Written
 * only by the functions (trigger and Apply), never edited directly.
 */
export interface Classification {
  category: Category;
  subCategory: string | null;
  source: ClassificationSource;
  /** The rule that matched; null unless source is 'rule'. */
  ruleId: string | null;
  /** Live rule set version used; null unless source is 'rule'. */
  ruleSetVersion: number | null;
  atIso: string;
}

export interface ApplyRulesRequest {
  rules: CategoryRule[];
  /**
   * The live version the work started from. Apply fails if the live rules have changed
   * since, so one admin cannot silently overwrite another's rules.
   */
  baseVersion: number;
}

export interface ApplyRulesResponse {
  /** The new live version. */
  version: number;
  /** Transactions whose shown category changed. */
  changed: number;
}

export interface SetManualCategoryRequest {
  transactionId: string;
  /** Null, or the AI's own answer, removes the manual category. */
  category: Category | null;
}

/** Most transactions one categorizeWithAi call takes; the dashboard sends bigger selections in parts. */
export const MAX_AI_TRANSACTIONS = 100;

export interface CategorizeWithAiRequest {
  transactionIds: string[];
}

export interface CategorizeWithAiResponse {
  /** Model id that answered, e.g. "gemini-4-hydrogen". */
  model: string;
  /** Transactions that got a new `ai` answer. */
  categorized: number;
  /** Ids the model gave no answer for; they keep their previous answer, if any. */
  missingIds: string[];
  /** Ids in batches whose model call failed. */
  failedIds: string[];
  /** Ids that no longer exist (e.g. a pending row replaced since). */
  notFoundIds: string[];
}

/** A selected transaction the rules get wrong, grouped by description, as sent to Adjust. */
export interface RuleMismatch {
  description: string;
  /** What it should be: the manual category if set, else the AI's. */
  label: Category;
  labelSource: 'manual' | 'ai';
  /** Selected transactions with this description and label. */
  count: number;
  /** The rule that matches it now (with another category); null when none does. */
  ruleId: string | null;
}

/** Another labeled transaction a rule already matches: what a change must not break. */
export interface RuleExample {
  ruleId: string;
  description: string;
  label: Category;
}

/** Most mismatches and examples one Adjust call takes, so the prompt stays small. */
export const MAX_ADJUST_MISMATCHES = 150;
export const MAX_ADJUST_EXAMPLES = 300;

export interface ProposeRuleChangesRequest {
  rules: CategoryRule[];
  mismatches: RuleMismatch[];
  examples: RuleExample[];
}

/** One change the model proposes to the rule table, with its reason. */
export type RuleOperation =
  | { action: 'add'; pattern: string; matchType: MatchType; category: Category; subCategory: string | null; reason: string }
  | {
      action: 'change';
      ruleId: string;
      pattern?: string;
      matchType?: MatchType;
      category?: Category;
      subCategory?: string | null;
      reason: string;
    }
  | { action: 'delete'; ruleId: string; reason: string };

export interface ProposeRuleChangesResponse {
  model: string;
  /** Valid operations, in the model's order. */
  operations: RuleOperation[];
  /** Operations dropped as invalid (unknown rule, bad regex, unknown category, ...). */
  dropped: number;
}

export const CATEGORIZATION_FUNCTIONS = {
  applyRules: 'applyRules',
  setManualCategory: 'setManualCategory',
  categorizeWithAi: 'categorizeWithAi',
  proposeRuleChanges: 'proposeRuleChanges'
} as const;
