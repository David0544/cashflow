import { useState } from 'react';
import {
  countWrites,
  draftProblem,
  editsFrom,
  EMPTY_MEMO_RULE,
  initialDraft,
  lineEdited,
  updateDraft,
  type MemoRuleDraft,
  type RuleChoice,
  type RuleDraft,
  type RuleEdit,
  type RuleLine,
  type RuleScope
} from '../../transactions/rules-view.js';
import { MAX_MEMO_TEXT, type Category, type CategoryDef } from '../../../../functions/src/categorization/api.js';
import { subCategoriesOf } from '../../transactions/categories-view.js';
import type { HomeTransaction } from '../../home/home-view.js';

interface Props {
  line: RuleLine;
  /** Every transaction, to count what Apply would write. */
  all: readonly HomeTransaction[];
  /** The transaction the dialog was opened from; empty when opened from the rules list. */
  selectedIds: ReadonlySet<string>;
  /** The categories list (ADR-016): each category's sub-categories to pick from. */
  categories: readonly CategoryDef[];
  /** Offer "+ this transaction": only when opened from a transaction. */
  allowSelected?: boolean;
  onApply: (edits: RuleEdit[]) => void;
  onCancel: () => void;
}

/** Who set a name's entry now: the AI, an admin, or nobody yet. */
export function sourceOf(line: RuleLine): string {
  return !line.entry ? 'Not in map' : line.entry.byUser ? 'You' : 'AI';
}

/**
 * Edit or create one name's rule (ADR-015), opened from a transaction or from the rules
 * list. The dropdown removes the name from the map, makes it ask each time, or sets its
 * category (with an optional sub-category from the category's list); "Apply to" says which
 * existing transactions follow; "Override manual" lets them replace categories set by hand.
 * "+ memo condition" adds a category for the name's transactions whose memo contains some
 * text (ADR-018).
 */
export function RulesDialog({ line, all, selectedIds, categories, allowSelected = true, onApply, onCancel }: Props) {
  const [draft, setDraft] = useState<RuleDraft>(() => initialDraft(line.entry));
  const update = (change: Partial<RuleDraft>) => setDraft((current) => updateDraft(current, change));
  const edits = editsFrom([line], new Map([[line.name, draft]]));
  const writes = countWrites(all, edits, selectedIds);
  const changed = lineEdited(line, draft);
  const problem = changed ? draftProblem(draft) : undefined;
  const isCategory = draft.choice !== '' && draft.choice !== 'remove' && draft.choice !== 'ask';
  const subs = isCategory ? subCategoriesOf(categories, draft.choice) : [];
  // A value the list lacks (set before it existed) stays choosable until changed.
  const unlisted = isCategory && draft.subCategory !== '' && !subs.some((sub) => sub.id === draft.subCategory);
  const memoRules = draft.memoRules ?? [];
  const setMemoRules = (next: MemoRuleDraft[]) => update({ memoRules: next });
  const title = line.entry ? 'Edit rule' : 'Create rule';

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <h2>{title}</h2>
        <div className="rule-name">
          <strong dir="auto">{line.sample}</strong>
          <span className="badge">{sourceOf(line)}</span>
        </div>
        <p className="muted">The name's rule decides the category of its transactions. Changes apply to new transactions; "Apply to" also updates existing ones.</p>

        <div className="form-row">
          <label className="field">
            Rule
            <select value={draft.choice} onChange={(event) => update({ choice: event.target.value as RuleChoice, subCategory: '' })}>
              {!line.entry && <option value="">— not in map —</option>}
              <option value="remove">Remove from map (ask the AI again)</option>
              <option value="ask">Ask each time</option>
              <option disabled>──────────</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            Sub-category
            <select value={isCategory ? draft.subCategory : ''} disabled={!isCategory} onChange={(event) => update({ subCategory: event.target.value })}>
              <option value="">{isCategory ? 'None' : ''}</option>
              {subs.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.label}
                </option>
              ))}
              {unlisted && <option value={draft.subCategory}>{draft.subCategory} (not in list)</option>}
            </select>
          </label>
          <label className="field">
            Apply to
            <select value={draft.scope} disabled={draft.choice === ''} onChange={(event) => update({ scope: event.target.value as RuleScope })}>
              <option value="future">Future only</option>
              {allowSelected && <option value="selected">+ this transaction</option>}
              <option value="history">+ all history ({line.history})</option>
            </select>
          </label>
          {line.manualHistory > 0 && (
            <label className="check" title="Also replace categories set by hand on this name's transactions">
              <input
                type="checkbox"
                checked={draft.overrideManual}
                disabled={draft.scope === 'future'}
                onChange={(event) => update({ overrideManual: event.target.checked })}
              />
              Override manual ({draft.scope === 'selected' ? line.manualSelected : line.manualHistory})
            </label>
          )}
        </div>

        {draft.choice !== 'remove' && (
          <div className="memo-rules">
            {memoRules.map((rule, index) => (
              <MemoRuleRow
                key={index}
                rule={rule}
                categories={categories}
                onChange={(next) => setMemoRules(memoRules.map((old, at) => (at === index ? next : old)))}
                onRemove={() => setMemoRules(memoRules.filter((_, at) => at !== index))}
              />
            ))}
            <button className="link small" onClick={() => setMemoRules([...memoRules, EMPTY_MEMO_RULE])}>
              + memo condition
            </button>
          </div>
        )}
        {problem && <p className="error small">{problem}</p>}

        <div className="actions">
          <button disabled={edits.length === 0 || problem !== undefined} onClick={() => onApply(edits)}>
            Apply ({writes} {writes === 1 ? 'transaction' : 'transactions'})
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}

interface MemoRuleRowProps {
  rule: MemoRuleDraft;
  categories: readonly CategoryDef[];
  onChange: (rule: MemoRuleDraft) => void;
  onRemove: () => void;
}

/**
 * One memo condition: "Memo contains [text] → [category] [sub-category] ✕", where the text
 * may list several, comma-separated, any of which matches. Checked in the order shown.
 */
function MemoRuleRow({ rule, categories, onChange, onRemove }: MemoRuleRowProps) {
  const subs = rule.category ? subCategoriesOf(categories, rule.category) : [];
  // A value the list lacks (set before it existed) stays choosable until changed.
  const unlisted = rule.subCategory !== '' && !subs.some((sub) => sub.id === rule.subCategory);
  return (
    <div className="memo-rule">
      <label>
        Memo contains{' '}
        <input
          dir="auto"
          value={rule.contains}
          maxLength={MAX_MEMO_TEXT}
          placeholder="text, or several: a, b"
          title="Comma-separated: the condition holds when the memo contains any of them"
          onChange={(event) => onChange({ ...rule, contains: event.target.value })}
        />
      </label>
      <span aria-hidden="true">→</span>
      <select value={rule.category} aria-label="Category" onChange={(event) => onChange({ ...rule, category: event.target.value as Category | '', subCategory: '' })}>
        <option value="">Category…</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.label}
          </option>
        ))}
      </select>
      <select value={rule.subCategory} aria-label="Sub-category" disabled={!rule.category} onChange={(event) => onChange({ ...rule, subCategory: event.target.value })}>
        <option value="">{rule.category ? 'None' : ''}</option>
        {subs.map((sub) => (
          <option key={sub.id} value={sub.id}>
            {sub.label}
          </option>
        ))}
        {unlisted && <option value={rule.subCategory}>{rule.subCategory} (not in list)</option>}
      </select>
      <button className="link" aria-label="Remove this memo condition" onClick={onRemove}>
        ✕
      </button>
    </div>
  );
}
