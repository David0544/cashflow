import { useState } from 'react';
import {
  countWrites,
  editsFrom,
  initialDraft,
  ruleChanged,
  type RuleChoice,
  type RuleDraft,
  type RuleEdit,
  type RuleLine,
  type RuleScope
} from '../../transactions/rules-view.js';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import { subCategoriesOf } from '../../transactions/categories-view.js';
import { CATEGORIES, CATEGORY_LABELS } from '../../transactions/transactions-view.js';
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
 * manual" lets them replace categories set by hand. Changed lines are highlighted.
 */
export function RulesDialog({ lines, all, selectedIds, categories, allowSelected = true, onApply, onCancel }: Props) {
  const [drafts, setDrafts] = useState<Map<string, RuleDraft>>(() => new Map(lines.map((line) => [line.name, initialDraft(line.entry)])));
  // Lines can change while the dialog is open (the table is live): a new one starts as it is.
  const draftOf = (line: RuleLine, from: ReadonlyMap<string, RuleDraft> = drafts) => from.get(line.name) ?? initialDraft(line.entry);
  const update = (line: RuleLine, change: Partial<RuleDraft>) =>
    setDrafts((current) => new Map(current).set(line.name, { ...draftOf(line, current), ...change }));
  const edits = editsFrom(lines, drafts);
  const writes = countWrites(all, edits, selectedIds);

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
                const changed = ruleChanged(line, draft) || draft.scope !== 'future';
                return (
                  <tr key={line.name} className={changed ? 'changed' : undefined}>
                    <td>
                      <div className="rule-name">
                        <span dir="auto">{line.sample}</span>
                        <span className="badge">{sourceOf(line)}</span>
                      </div>
                    </td>
                    <td>
                      <select value={draft.choice} onChange={(event) => update(line, { choice: event.target.value as RuleChoice, subCategory: '' })}>
                        {!line.entry && <option value="">— not in map —</option>}
                        <option value="remove">Remove from map (ask the AI again)</option>
                        <option value="ask">Ask each time</option>
                        <option disabled>──────────</option>
                        {CATEGORIES.map((category) => (
                          <option key={category} value={category}>
                            {CATEGORY_LABELS[category]}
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
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="actions">
          <button disabled={edits.length === 0} onClick={() => onApply(edits)}>
            Apply ({edits.length} {edits.length === 1 ? 'rule' : 'rules'}, {writes} {writes === 1 ? 'transaction' : 'transactions'})
          </button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
