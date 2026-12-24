import { useId, useState } from 'react';
import { DAY_PRESETS, isValidRange, lastDaysRange, MAX_DAYS_BACK, monthRange, parseDaysBack, type DateRange } from '../../home/home-view.js';

interface Props {
  range: DateRange;
  onChange: (range: DateRange) => void;
}

/**
 * From/to dates, "Last … days" (pick 30, 60 or 90, or type a count) and This month / Last
 * month shortcuts. Only a valid range is applied.
 */
export function DateRangeFilter({ range, onChange }: Props) {
  // The inputs keep half-edited values; the applied range changes once they make sense.
  const [draft, setDraft] = useState(range);
  // The day count as typed; cleared when the dates are set another way, as it no longer describes them.
  const [days, setDays] = useState('');
  const presetsId = useId();
  const apply = (next: DateRange) => {
    setDraft(next);
    if (isValidRange(next)) {
      onChange(next);
    }
  };
  const applyDates = (next: DateRange) => {
    setDays('');
    apply(next);
  };
  const shortcut = (offset: number) => applyDates(monthRange(new Date(), offset));
  const applyDays = (value: string) => {
    setDays(value);
    const count = parseDaysBack(value);
    if (count !== undefined) {
      apply(lastDaysRange(new Date(), count));
    }
  };

  return (
    <div className="form-row">
      <label className="field">
        From
        <input type="date" value={draft.from} max={draft.to} onChange={(event) => applyDates({ ...draft, from: event.target.value })} />
      </label>
      <label className="field">
        To
        <input type="date" value={draft.to} min={draft.from} onChange={(event) => applyDates({ ...draft, to: event.target.value })} />
      </label>
      <label className="field">
        Last … days
        <input
          className="amount-input"
          type="number"
          min={1}
          max={MAX_DAYS_BACK}
          step={1}
          list={presetsId}
          value={days}
          placeholder="days"
          title="From this many days ago through today: pick 30, 60 or 90, or type a number"
          onChange={(event) => applyDays(event.target.value)}
        />
        <datalist id={presetsId}>
          {DAY_PRESETS.map((count) => (
            <option key={count} value={count} />
          ))}
        </datalist>
      </label>
      <button onClick={() => shortcut(0)}>This month</button>
      <button onClick={() => shortcut(-1)}>Last month</button>
    </div>
  );
}
