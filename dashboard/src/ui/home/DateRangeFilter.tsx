import { useState } from 'react';
import { isValidRange, monthRange, type DateRange } from '../../home/home-view.js';

interface Props {
  range: DateRange;
  onChange: (range: DateRange) => void;
}

/** From/to dates plus This month / Last month shortcuts. Only a valid range is applied. */
export function DateRangeFilter({ range, onChange }: Props) {
  // The inputs keep half-edited values; the applied range changes once they make sense.
  const [draft, setDraft] = useState(range);
  const apply = (next: DateRange) => {
    setDraft(next);
    if (isValidRange(next)) {
      onChange(next);
    }
  };
  const shortcut = (offset: number) => apply(monthRange(new Date(), offset));

  return (
    <div className="form-row">
      <label className="field">
        From
        <input type="date" value={draft.from} max={draft.to} onChange={(event) => apply({ ...draft, from: event.target.value })} />
      </label>
      <label className="field">
        To
        <input type="date" value={draft.to} min={draft.from} onChange={(event) => apply({ ...draft, to: event.target.value })} />
      </label>
      <button onClick={() => shortcut(0)}>This month</button>
      <button onClick={() => shortcut(-1)}>Last month</button>
    </div>
  );
}
