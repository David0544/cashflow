import {
  draftProblem,
  EMPTY_MEMO_RULE,
  lineEdited,
  updateDraft,
  type MemoRuleDraft,
  type RuleChoice,
  type RuleDraft,
  type RuleLine,
  type DraftProblem,
  type RuleScope
} from '../../transactions/rules-view.js';
import { en, type Messages } from '../../i18n/en.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { MAX_MEMO_TEXT, type Category, type CategoryDef } from '../../../../functions/src/categorization/api.js';
import { subCategoriesOf } from '../../transactions/categories-view.js';

interface Props {
  line: RuleLine;
  draft: RuleDraft;
  onChange: (draft: RuleDraft) => void;
  /** The categories list (ADR-016): each category's sub-categories to pick from. */
  categories: readonly CategoryDef[];
  /** Offer "+ this transaction": only when editing from a transaction. */
  allowSelected?: boolean;
}

/** Who set a name's entry now: the AI, an admin, or nobody yet. */
export function sourceOf(line: RuleLine, m: Messages['rules'] = en.rules): string {
  return m.sources[!line.entry ? 'none' : line.entry.byUser ? 'you' : 'ai'];
}

/** Why the draft cannot be saved as it is, or undefined (also when it is unchanged). */
export function ruleProblem(line: RuleLine, draft: RuleDraft): DraftProblem | undefined {
  return lineEdited(line, draft) ? draftProblem(draft) : undefined;
}

/**
 * One name's rule (ADR-015), controlled by its parent: the transaction dialog and the
 * Categorization tab's rule dialog. The dropdown removes the name from the map, makes it
 * ask each time, or sets its category (with an optional sub-category from the category's
 * list); "Apply to" says which existing transactions follow; "Override manual" lets them
 * replace categories set by hand. "+ condition" adds a category for the name's
 * transactions whose memo contains some text, whose amount is in a range, or both
 * (ADR-018, ADR-022).
 */
export function RuleSection({ line, draft, onChange, categories, allowSelected = true }: Props) {
  const t = useT();
  const m = t.rules;
  const update = (change: Partial<RuleDraft>) => onChange(updateDraft(draft, change));
  const isCategory = draft.choice !== '' && draft.choice !== 'remove' && draft.choice !== 'ask';
  const subs = isCategory ? subCategoriesOf(categories, draft.choice) : [];
  // A value the list lacks (set before it existed) stays choosable until changed.
  const unlisted = isCategory && draft.subCategory !== '' && !subs.some((sub) => sub.id === draft.subCategory);
  const memoRules = draft.memoRules ?? [];
  const setMemoRules = (next: MemoRuleDraft[]) => update({ memoRules: next });
  const problem = ruleProblem(line, draft);

  return (
    <div className="rule-section">
      <div className="rule-name">
        <strong dir="auto">{line.sample}</strong>
        <span className="badge">{sourceOf(line, m)}</span>
      </div>
      <p className="muted small">{m.intro}</p>

      <div className="form-row">
        <label className="field">
          {m.rule}
          <select value={draft.choice} onChange={(event) => update({ choice: event.target.value as RuleChoice, subCategory: '' })}>
            {!line.entry && <option value="">{m.notInMap}</option>}
            <option value="remove">{m.remove}</option>
            <option value="ask">{m.ask}</option>
            <option disabled>──────────</option>
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {m.subCategory}
          <select value={isCategory ? draft.subCategory : ''} disabled={!isCategory} onChange={(event) => update({ subCategory: event.target.value })}>
            <option value="">{isCategory ? t.common.none : ''}</option>
            {subs.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.label}
              </option>
            ))}
            {unlisted && <option value={draft.subCategory}>{t.common.notInList(draft.subCategory)}</option>}
          </select>
        </label>
        <label className="field">
          {m.applyTo}
          <select value={draft.scope} disabled={draft.choice === ''} onChange={(event) => update({ scope: event.target.value as RuleScope })}>
            <option value="future">{m.future}</option>
            {allowSelected && <option value="selected">{m.thisTransaction}</option>}
            <option value="history">{m.history(line.history)}</option>
          </select>
        </label>
        {line.manualHistory > 0 && (
          <label className="check" title={m.overrideHint}>
            <input
              type="checkbox"
              checked={draft.overrideManual}
              disabled={draft.scope === 'future'}
              onChange={(event) => update({ overrideManual: event.target.checked })}
            />
            {m.overrideManual(draft.scope === 'selected' ? line.manualSelected : line.manualHistory)}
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
            {m.addCondition}
          </button>
        </div>
      )}
      {problem && <p className="error small">{m.problems[problem]}</p>}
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
 * One condition: "Memo contains [text] Amount [from] to [to] → [category] [sub-category] ✕".
 * The text may list several, comma-separated, any of which matches; the amount reads as
 * the Transactions tab's Amount filter. Either part may stay empty, not both. Checked in
 * the order shown.
 */
function MemoRuleRow({ rule, categories, onChange, onRemove }: MemoRuleRowProps) {
  const t = useT();
  const m = t.rules;
  const subs = rule.category ? subCategoriesOf(categories, rule.category) : [];
  // A value the list lacks (set before it existed) stays choosable until changed.
  const unlisted = rule.subCategory !== '' && !subs.some((sub) => sub.id === rule.subCategory);
  return (
    <div className="memo-rule">
      <label>
        {m.memoContains}{' '}
        <input
          dir="auto"
          value={rule.contains}
          maxLength={MAX_MEMO_TEXT}
          placeholder={m.memoPlaceholder}
          title={m.memoHint}
          onChange={(event) => onChange({ ...rule, contains: event.target.value })}
        />
      </label>
      <label title={m.amountHint}>
        {m.amount}{' '}
        <input
          className="amount-input"
          inputMode="decimal"
          value={rule.minAmount ?? ''}
          placeholder={m.from}
          aria-label={m.amountFrom}
          onChange={(event) => onChange({ ...rule, minAmount: event.target.value })}
        />{' '}
        {m.to}{' '}
        <input
          className="amount-input"
          inputMode="decimal"
          value={rule.maxAmount ?? ''}
          placeholder={m.to}
          aria-label={m.amountTo}
          onChange={(event) => onChange({ ...rule, maxAmount: event.target.value })}
        />
      </label>
      <span aria-hidden="true">{m.arrow}</span>
      <select value={rule.category} aria-label={m.category} onChange={(event) => onChange({ ...rule, category: event.target.value as Category | '', subCategory: '' })}>
        <option value="">{m.categoryPick}</option>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.label}
          </option>
        ))}
      </select>
      <select value={rule.subCategory} aria-label={m.subCategory} disabled={!rule.category} onChange={(event) => onChange({ ...rule, subCategory: event.target.value })}>
        <option value="">{rule.category ? t.common.none : ''}</option>
        {subs.map((sub) => (
          <option key={sub.id} value={sub.id}>
            {sub.label}
          </option>
        ))}
        {unlisted && <option value={rule.subCategory}>{t.common.notInList(rule.subCategory)}</option>}
      </select>
      <button className="link" aria-label={m.removeCondition} onClick={onRemove}>
        ✕
      </button>
    </div>
  );
}
