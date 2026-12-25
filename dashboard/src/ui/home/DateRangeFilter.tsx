import { useId, useState } from 'react';
import { DAY_PRESETS, isValidRange, lastDaysRange, MAX_DAYS_BACK, MONTH_SHORTCUTS, activeMonthShortcut, monthShortcutRange, parseDaysBack, type DateRange } from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  range: DateRange;
  onChange: (range: DateRange) => void;
}

/**
 * Two lines: the month shortcuts (this month, last month, the two months before this one; the one
 * whose dates are shown looks chosen), then from/to dates and "Last … days" (pick 30, 60 or 90, or type a count). Only a valid range is applied.
 */
export function DateRangeFilter({ range, onChange }: Props) {
  const t = useT();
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
  const active = activeMonthShortcut(range, new Date());
  const applyDays = (value: string) => {
    setDays(value);
    const count = parseDaysBack(value);
    if (count !== undefined) {
      apply(lastDaysRange(new Date(), count));
    }
  };

  return (
    <div className="date-range">
      <div className="date-shortcuts">
        {MONTH_SHORTCUTS.map((shortcut) => (
          <button key={shortcut} aria-pressed={shortcut === active} onClick={() => applyDates(monthShortcutRange(shortcut, new Date()))}>
            {t.home[shortcut]}
          </button>
        ))}
      </div>
      <div className="form-row">
        <label className="field">
          {t.home.from}
          <input type="date" value={draft.from} max={draft.to} onChange={(event) => applyDates({ ...draft, from: event.target.value })} />
        </label>
        <label className="field">
          {t.home.to}
          <input type="date" value={draft.to} min={draft.from} onChange={(event) => applyDates({ ...draft, to: event.target.value })} />
        </label>
        <label className="field days-field">
          {t.home.lastDays}
          <input
            className="days-input"
            type="number"
            min={1}
            max={MAX_DAYS_BACK}
            step={1}
            list={presetsId}
            value={days}
            placeholder={t.home.days}
            title={t.home.daysHint}
            onChange={(event) => applyDays(event.target.value)}
          />
          <datalist id={presetsId}>
            {DAY_PRESETS.map((count) => (
              <option key={count} value={count} />
            ))}
          </datalist>
        </label>
      </div>
    </div>
  );
}
