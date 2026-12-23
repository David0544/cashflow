interface Props {
  question: string;
  onChoose: (resetManual: boolean) => void;
  onCancel: () => void;
}

/** "Categorize selected"'s question when some selected rows have a category set manually. */
export function ResetManualDialog({ question, onChoose, onCancel }: Props) {
  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
        <p>{question}</p>
        <div className="actions">
          <button onClick={() => onChoose(true)}>Reset them too</button>
          <button onClick={() => onChoose(false)}>Skip them</button>
          <button onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </div>
  );
}
