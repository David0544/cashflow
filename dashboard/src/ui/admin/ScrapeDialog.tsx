import { useState } from 'react';
import type { CredentialSummary } from '../../../../functions/src/credentials/api.js';
import type { RequestScrapeRequest } from '../../../../functions/src/commands/api.js';
import {
  initialScrapeForm,
  retryWarning,
  scrapeFormProblem,
  scrapeRequest,
  startDateBounds,
  type ScrapeForm
} from '../../admin/commands-view.js';
import type { LastScrape } from '../../admin/credentials-view.js';
import { LinkedText } from '../LinkedText.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  accounts: CredentialSummary[];
  lastScrapeOf: (accountId: string) => LastScrape | undefined;
  now: Date;
  onScrape: (request: RequestScrapeRequest) => void;
  onCancel: () => void;
}

/**
 * Scrape…: which accounts to scrape, and from when, the last successful scrape or a chosen
 * day; the scrape always runs up to today. An account whose last scrape failed starts
 * unticked, with the error beside it.
 */
export function ScrapeDialog({ accounts, lastScrapeOf, now, onScrape, onCancel }: Props) {
  const t = useT();
  const m = t.settings;
  const [form, setForm] = useState<ScrapeForm>(() =>
    initialScrapeForm(accounts.map((account) => ({ id: account.id, lastScrape: lastScrapeOf(account.id) })))
  );
  const change = (next: Partial<ScrapeForm>) => setForm((current) => ({ ...current, ...next }));
  const toggle = (id: string, ticked: boolean) =>
    change({ accountIds: ticked ? [...form.accountIds, id] : form.accountIds.filter((other) => other !== id) });
  const bounds = startDateBounds(now);
  const problem = scrapeFormProblem(form, now, m);
  const allIds = accounts.map((account) => account.id);

  return (
    <div className="dialog-backdrop" onClick={onCancel}>
      <div className="dialog" role="dialog" aria-modal="true" aria-label={m.scrapeTitle} onClick={(event) => event.stopPropagation()}>
        <h3>{m.scrapeTitle}</h3>
        <fieldset className="choices">
          <legend>
            {m.accounts}{' '}
            <button type="button" className="link small" onClick={() => change({ accountIds: allIds })}>
              {t.common.all}
            </button>{' '}
            <button type="button" className="link small" onClick={() => change({ accountIds: [] })}>
              {t.common.none}
            </button>
          </legend>
          {accounts.map((account) => {
            const warning = retryWarning(lastScrapeOf(account.id), m);
            return (
              <label key={account.id} className="choice">
                <input
                  type="checkbox"
                  checked={form.accountIds.includes(account.id)}
                  onChange={(event) => toggle(account.id, event.target.checked)}
                />
                <span>
                  {account.id} <span className="muted">· {account.companyName}</span>
                  {warning && (
                    <span className="error small choice-note">
                      <LinkedText text={warning} />
                    </span>
                  )}
                </span>
              </label>
            );
          })}
        </fieldset>
        <fieldset className="choices">
          <legend>{m.from}</legend>
          <label className="choice">
            <input type="radio" name="scrape-from" checked={form.from === 'last'} onChange={() => change({ from: 'last' })} />
            <span>
              {m.fromLast} <span className="muted small choice-note">{m.fromLastHint}</span>
            </span>
          </label>
          <label className="choice">
            <input type="radio" name="scrape-from" checked={form.from === 'date'} onChange={() => change({ from: 'date' })} />
            <span>
              {m.fromDate}{' '}
              <input
                type="date"
                min={bounds.min}
                max={bounds.max}
                value={form.startDate}
                onChange={(event) => change({ from: 'date', startDate: event.target.value })}
              />
              <span className="muted small choice-note">{m.fromDateHint}</span>
            </span>
          </label>
        </fieldset>
        {problem && <p className="muted small">{problem}</p>}
        <div className="actions">
          <button disabled={problem !== undefined} onClick={() => onScrape(scrapeRequest(form, allIds))}>
            {m.scrape}
          </button>
          <button onClick={onCancel}>{t.common.cancel}</button>
        </div>
      </div>
    </div>
  );
}
