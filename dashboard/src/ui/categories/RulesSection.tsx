import { newRuleId, type CategoryRule } from '../../categories/categories-view.js';
import { describeScore } from '../../categories/evaluation.js';
import type { useWorkbench } from '../../categories/useWorkbench.js';
import { formatDateTime } from '../../format.js';
import { RuleRow, type RuleMark } from './RuleRow.js';

type Props = ReturnType<typeof useWorkbench> & {
  /** False until every transaction has loaded; Evaluate scores the whole history. */
  canEvaluate: boolean;
  onEvaluate: () => void;
  /** False while no transaction is checked: Adjust works on the checked ones. */
  canAdjust: boolean;
  onAdjust: () => void;
  /** Asks for confirmation (with what would change), then applies. */
  onApply: () => void;
};

/**
 * The rules table and its workbench, kept in this browser: Evaluate scores the rules
 * against every transaction and saves the result in the history, ◀ ▶ opens earlier
 * evaluations with their rules, and only Apply sends rules to the server. Adjust asks the
 * model to change the table for the checked rows the rules get wrong; its changes are
 * highlighted (reason on hover) until the table is replaced.
 */
export function RulesSection(props: Props) {
  const { loaded, rules, baseVersion, liveVersion, liveMoved, pendingChanges, evaluations, cursor, edited, busy, adjusting, proposal, error, message } = props;
  const { edit, back, forward, loadLive, canEvaluate, onEvaluate, canAdjust, onAdjust, onApply } = props;
  const restorable = proposal?.deleted.filter(({ rule }) => !rules.some((current) => current.id === rule.id)) ?? [];
  const { added, removed, changed } = pendingChanges;
  const differsFromLive = added + removed + changed > 0;
  const opened = cursor === null ? undefined : evaluations[cursor];
  const update = (index: number, rule: CategoryRule) => edit(rules.map((current, i) => (i === index ? rule : current)));

  return (
    <section>
      <div className="section-header">
        <h2>Rules</h2>
        <div className="actions">
          <button
            onClick={() => edit([...rules, { id: newRuleId(rules), pattern: '', matchType: 'contains', category: 'other', subCategory: null, enabled: true }])}
          >
            Add rule
          </button>
          <button
            disabled={!canAdjust || adjusting}
            onClick={onAdjust}
            title="Ask the AI to change the rules so they give the checked transactions their label (manual, else AI)"
          >
            {adjusting ? 'Adjusting…' : 'Adjust rules (AI)'}
          </button>
          <button disabled={!canEvaluate} onClick={onEvaluate}>
            Evaluate
          </button>
          <button disabled={evaluations.length === 0 || cursor === 0} onClick={back} title="Previous evaluation">
            ◀
          </button>
          <span className="muted">{evaluations.length === 0 ? 'no evaluations' : `#${(cursor ?? evaluations.length - 1) + 1} of ${evaluations.length}`}</span>
          <button disabled={cursor === null || cursor >= evaluations.length - 1} onClick={forward} title="Next evaluation">
            ▶
          </button>
          <button disabled={busy || (!differsFromLive && !liveMoved)} onClick={loadLive} title="Replace the table with the live rules">
            Load live
          </button>
          <button disabled={busy || !differsFromLive || liveMoved} onClick={onApply}>
            {busy ? 'Applying…' : 'Apply'}
          </button>
        </div>
      </div>

      <p className="muted">
        Live version {liveVersion}. Kept in this browser until Apply
        {differsFromLive ? `: ${added} added, ${removed} removed, ${changed} changed.` : '; same as live.'} Matched against the
        description ignoring case and extra spaces: exact first, then the longest "contains", then regex.
      </p>
      {liveMoved && (
        <p className="warning">
          Someone applied version {liveVersion} after you started from version {baseVersion}. Apply is blocked: Load live, then redo
          your changes and evaluate.
        </p>
      )}
      {opened && (
        <p className={edited ? 'muted' : undefined}>
          <strong>#{cursor! + 1}</strong> · {formatDateTime(opened.atIso)} · {describeScore(opened.score).join(' · ')}
          {edited && ' — edited since; Evaluate to score the changes'}
        </p>
      )}
      {error && <p className="error">{error}</p>}
      {message && <p className="muted">{message}</p>}
      {restorable.length > 0 && (
        <ul className="muted">
          {restorable.map(({ rule, reason }) => (
            <li key={rule.id}>
              Deleted: <span dir="auto">{rule.pattern}</span> ({rule.matchType}) → {rule.category}. {reason}{' '}
              <button className="link" onClick={() => edit([...rules, rule])}>
                Restore
              </button>
            </li>
          ))}
        </ul>
      )}

      {!loaded ? (
        <p className="muted">Loading…</p>
      ) : rules.length === 0 ? (
        <p className="muted">No rules yet. Add one, or use "+ rule" on a transaction below.</p>
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>On</th>
              <th>Pattern</th>
              <th>Match</th>
              <th>Category</th>
              <th>Subcategory</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rules.map((rule, index) => (
              <RuleRow
                key={rule.id}
                rule={rule}
                mark={markOf(rule.id, proposal)}
                onChange={(next) => update(index, next)}
                onDelete={() => edit(rules.filter((_, i) => i !== index))}
              />
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function markOf(id: string, proposal: Props['proposal']): RuleMark | undefined {
  const added = proposal?.added.get(id);
  if (added !== undefined) {
    return { kind: 'added', reason: added };
  }
  const changed = proposal?.changed.get(id);
  return changed === undefined ? undefined : { kind: 'changed', reason: changed };
}
