import { MATCH_TYPES, MAX_PATTERN_LENGTH, MAX_SUBCATEGORY_LENGTH } from '../../../../functions/src/categorization/api.js';
import type { CategoryRule } from '../../categories/categories-view.js';
import { CategorySelect } from './CategorySelect.js';

/** A rule the last Adjust added or changed, with the model's reason. */
export interface RuleMark {
  kind: 'added' | 'changed';
  reason: string;
}

interface Props {
  rule: CategoryRule;
  mark?: RuleMark;
  onChange: (rule: CategoryRule) => void;
  onDelete: () => void;
}

/** One editable rule; every change goes to the local draft. */
export function RuleRow({ rule, mark, onChange, onDelete }: Props) {
  const className = [rule.enabled ? '' : 'muted', mark ? `proposed-${mark.kind}` : ''].join(' ').trim() || undefined;
  return (
    <tr className={className} title={mark && `AI ${mark.kind}: ${mark.reason}`}>
      <td>
        <input type="checkbox" checked={rule.enabled} onChange={(event) => onChange({ ...rule, enabled: event.target.checked })} />
      </td>
      <td>
        <input
          className="wide-input"
          dir="auto"
          value={rule.pattern}
          maxLength={MAX_PATTERN_LENGTH}
          placeholder="e.g. שופרסל"
          onChange={(event) => onChange({ ...rule, pattern: event.target.value })}
        />
      </td>
      <td>
        <select value={rule.matchType} onChange={(event) => onChange({ ...rule, matchType: event.target.value as CategoryRule['matchType'] })}>
          {MATCH_TYPES.map((type) => (
            <option key={type} value={type}>
              {type}
            </option>
          ))}
        </select>
      </td>
      <td>
        <CategorySelect value={rule.category} onChange={(category) => category && onChange({ ...rule, category })} />
      </td>
      <td>
        <input
          value={rule.subCategory ?? ''}
          maxLength={MAX_SUBCATEGORY_LENGTH}
          placeholder="optional"
          onChange={(event) => onChange({ ...rule, subCategory: event.target.value || null })}
        />
      </td>
      <td className="actions">
        <button className="danger" onClick={onDelete}>
          Delete
        </button>
      </td>
    </tr>
  );
}
