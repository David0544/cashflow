import { useState } from 'react';
import { countWrites, editsFrom, initialDraft, type RuleDraft, type RuleEdit, type RuleLine } from '../../transactions/rules-view.js';
import type { CategoryDef } from '../../../../functions/src/categorization/api.js';
import type { HomeTransaction } from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';
import { RuleSection, ruleProblem } from './RuleSection.js';

interface Props {
  line: RuleLine;
  /** Every transaction, to count what Apply would write. */
  all: readonly HomeTransaction[];
  /** The categories list (ADR-016): each category's sub-categories to pick from. */
  categories: readonly CategoryDef[];
  onApply: (edits: RuleEdit[]) => void;
  onCancel: () => void;
}

/**
 * The Categorization tab's dialog for one name's rule (ADR-015): the rule section alone,
 * reaching future transactions or all history (no transaction is selected here).
 */
export function RulesDialog({ line, all, categories, onApply, onCancel }: Props) {
  const t = useT();
  const [draft, setDraft] = useState<RuleDraft>(() => initialDraft(line.entry));
  const edits = editsFrom([line], new Map([[line.name, draft]]));
  const writes = countWrites(all, edits, new Set());
  const title = line.entry ? t.rules.editRule : t.rules.createRule;

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog wide" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <h2>{title}</h2>
        <RuleSection line={line} draft={draft} onChange={setDraft} categories={categories} allowSelected={false} />
        <div className="actions">
          <button disabled={edits.length === 0 || ruleProblem(line, draft) !== undefined} onClick={() => onApply(edits)}>
            {t.rules.apply(writes)}
          </button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </div>
      </div>
    </div>
  );
}
