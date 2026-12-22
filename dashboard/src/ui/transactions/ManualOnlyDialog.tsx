import type { HistoryChoice } from '../../../../functions/src/categorization/api.js';
import type { ManualOnlyQuestion } from '../../transactions/transactions-view.js';

interface Props {
  question: ManualOnlyQuestion;
  onChoose: (history: HistoryChoice) => void;
  onCancel: () => void;
}

/** The manual-only checkbox's question: what happens to past transactions of the name. */
export function ManualOnlyDialog({ question, onChoose, onCancel }: Props) {
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <p dir="auto">{question.title}</p>
        {question.options.map((option) => (
          <div key={option.history} className="dialog-option">
            <button onClick={() => onChoose(option.history)}>{option.label}</button>
            <span className="muted">{option.detail}</span>
          </div>
        ))}
        <div className="actions">
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
