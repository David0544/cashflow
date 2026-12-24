import { Fragment, useState } from 'react';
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
  lines: RuleLine[];
  /** Every transaction, to count what Apply would write. */
  all: readonly HomeTransaction[];
  selectedIds: ReadonlySet<string>;
  /** The categories list (ADR-016): each category's sub-categories to pick from. */
  categories: readonly CategoryDef[];
  /** Offer "+ selected": only when the lines come from selected transactions. */
  allowSelected?: boolean;
  onApply: (edits: RuleEdit[]) => void;
  onCancel: () => void;
}

/** Who set a name's entry now: the AI, an admin, or nobody yet. */
export function sourceOf(line: RuleLine): string {
  return !line.entry ? 'Not in map' : line.entry.byUser ? 'You' : 'AI';
}

/**
 * "Edit rules" (ADR-015): one line per name among the selected rows. Each line's dropdown
 * removes the name from the map, makes it ask each time, or sets its category (with an
 * optional sub-category from the category's list); "Apply to" says which existing transactions follow; "Override
 * manual" lets them replace categories set by hand. "+ memo condition" adds a category for
 * the name's transactions whose memo contains some text (ADR-018). Changed lines are highlighted.
 */
export function RulesDialog({ lines, all, selectedIds, categories, allowSelected = true, onApply, onCancel }: Props) {
  const [drafts, setDrafts] = useState<Map<string, RuleDraft>>(() => new Map(lines.map((line) => [line.name, initialDraft(line.entry)])));
  // Lines can change while the dialog is open (the table is live): a new one starts as it is.
  const draftOf = (line: RuleLine, from: ReadonlyMap<string, RuleDraft> = drafts) => from.get(line.name) ?? initialDraft(line.entry);
  const update = (line: RuleLine, change: Partial<RuleDraft>) =>
    setDrafts((current) => new Map(current).set(line.name, updateDraft(draftOf(line, current), change)));
  const edits = editsFrom(lines, drafts);
  const writes = countWrites(all, edits, selectedIds);
  const blocked = lines.some((line) => lineEdited(line, draftOf(line)) && draftProblem(draftOf(line)) !== undefined);
  const setMemoRules = (line: RuleLine, memoRules: MemoRuleDraft[]) => update(line, { memoRules });

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label="Edit rules" onClick={(event) => event.stopPropagation()}>
        <h2>Edit rules</h2>
        <p className="muted">Each name's rule decides the category of its transactions. Changes apply to new transactions; "Apply to" also updates existing ones.</p>
        <div className="table-wrap">
          <table className="table rules-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Rule</th>
                <th>Sub-category</th>
                <th>Apply to</th>
                <th>Manual</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => {
                const draft = draftOf(line);
                const isCategory = draft.choice !== '' && draft.choice !== 'remove' && draft.choice !== 'ask';
                const subs = isCategory ? subCategoriesOf(categories, draft.choice) : [];
                // A value the list lacks (set before it existed) stays choosable until changed.
                const unlisted = isCategory && draft.subCategory !== '' && !subs.some((sub) => sub.id === draft.subCategory);
                const changed = lineEdited(line, draft);
                const memoRules = draft.memoRules ?? [];
                const problem = changed ? draftProblem(draft) : undefined;
                return (
                  <Fragment key={line.name}>
                    <tr className={changed ? 'changed' : undefined}>
                      <td>
                        <div className="rule-name">
                          <span dir="auto">{line.sample}</span>
                          <span className="badge">{sourceOf(line)}</span>
                        </div>
                        {draft.choice !== 'remove' && (
                          <button className="link small" onClick={() => setMemoRules(line, [...memoRules, EMPTY_MEMO_RULE])}>
                            + memo condition
                          </button>
                        )}
                      </td>
                      <td>
                        <select value={draft.choice} onChange={(event) => update(line, { choice: event.target.value as RuleChoice, subCategory: '' })}>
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
                      </td>
                      <td>
                        <select value={isCategory ? draft.subCategory : ''} disabled={!isCategory} onChange={(event) => update(line, { subCategory: event.target.value })}>
                          <option value="">{isCategory ? 'None' : ''}</option>
                          {subs.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.label}
                            </option>
                          ))}
                          {unlisted && <option value={draft.subCategory}>{draft.subCategory} (not in list)</option>}
                        </select>
                      </td>
                      <td>
                        <select
                          value={draft.scope}
                          disabled={draft.choice === ''}
                          onChange={(event) => update(line, { scope: event.target.value as RuleScope })}
                        >
                          <option value="future">Future only</option>
                          {allowSelected && <option value="selected">+ selected ({line.selected})</option>}
                          <option value="history">+ all history ({line.history})</option>
                        </select>
                      </td>
                      <td>
                        {line.manualHistory > 0 ? (
                          <label className="check" title="Also replace categories set by hand on this name's transactions">
                            <input
                              type="checkbox"
                              checked={draft.overrideManual}
                              disabled={draft.scope === 'future'}
                              onChange={(event) => update(line, { overrideManual: event.target.checked })}
                            />
                            Override {draft.scope === 'selected' ? line.manualSelected : line.manualHistory}
                          </label>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                    {draft.choice !== 'remove' && (memoRules.length > 0 || problem) && (
                      <tr className={changed ? 'changed memo-rules' : 'memo-rules'}>
                        <td colSpan={5}>
                          {memoRules.map((rule, index) => (
                            <MemoRuleRow
                              key={index}
                              rule={rule}
                              categories={categories}
                              onChange={(next) => setMemoRules(line, memoRules.map((old, at) => (at === index ? next : old)))}
                              onRemove={() => setMemoRules(line, memoRules.filter((_, at) => at !== index))}
                            />
                          ))}
                          {problem && <p className="error small">{problem}</p>}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="actions">
          <button disabled={edits.length === 0 || blocked} onClick={() => onApply(edits)}>
            Apply ({edits.length} {edits.length === 1 ? 'rule' : 'rules'}, {writes} {writes === 1 ? 'transaction' : 'transactions'})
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
