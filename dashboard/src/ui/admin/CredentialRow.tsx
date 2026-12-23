import { useEffect, useState, type FormEvent } from 'react';
import type { CredentialSummary } from '../../../../functions/src/credentials/api.js';
import type { ScrapeCommand, TrustCommand } from '../../../../functions/src/commands/api.js';
import {
  companyById,
  filledFields,
  loginLines,
  REVEAL_SECONDS,
  type LastScrape
} from '../../admin/credentials-view.js';
import { needsDeviceTrust, retryWarning } from '../../admin/commands-view.js';
import { formatDateTime } from '../../format.js';
import { LoginFieldInputs } from './LoginFieldInputs.js';
import { ScrapeButton } from './ScrapeButton.js';
import { TrustDevice } from './TrustDevice.js';

interface Props {
  account: CredentialSummary;
  lastScrape?: LastScrape;
  pending: boolean;
  onUpdateLogin: (credentials: Record<string, string>) => Promise<boolean>;
  onRemove: () => void;
  onReveal: () => Promise<Record<string, string> | undefined>;
  activeCommand?: ScrapeCommand;
  now: Date;
  onScrape: () => Promise<string | undefined>;
  /** The newest trust command, for a bank that needs a device trust (ADR-017). */
  trustCommand?: TrustCommand;
  onTrust: () => Promise<string | undefined>;
  onSubmitTrustCode: (commandId: string, code: string) => Promise<string | undefined>;
}

/**
 * One account: name, bank, masked login, last scrape result with Scrape now (and Trust
 * device for a bank that sends SMS codes to unknown devices), and
 * Change login / Remove. Scrape now asks first when the last scrape failed.
 * Show fetches the full login and hides it again after REVEAL_SECONDS. Change login opens
 * a form under the row; empty fields keep their stored values.
 */
export function CredentialRow(props: Props) {
  const { account, lastScrape, pending, onUpdateLogin, onRemove, onReveal, activeCommand, now, onScrape } = props;
  const { trustCommand, onTrust, onSubmitTrustCode } = props;
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  const [revealed, setRevealed] = useState<Record<string, string>>();
  const company = companyById(account.companyId);

  // The login stays in the page only briefly; the timer restarts on each Show.
  useEffect(() => {
    if (!revealed) return;
    const timer = setTimeout(() => setRevealed(undefined), REVEAL_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [revealed]);

  async function toggleReveal() {
    setRevealed(revealed ? undefined : await onReveal());
  }

  function close() {
    setEditing(false);
    setValues({});
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (await onUpdateLogin(filledFields(values))) {
      close();
    }
  }

  return (
    <>
      <tr>
        <td>{account.id}</td>
        <td>{account.companyName}</td>
        <td>
          {revealed ? (
            <dl className="login">
              {loginLines(company, revealed).map((line) => (
                <div key={line.label}>
                  <dt>{line.label}</dt>
                  <dd>{line.value}</dd>
                </div>
              ))}
            </dl>
          ) : (
            <span className="muted">{account.maskedLogin}</span>
          )}{' '}
          <button className="link" disabled={pending} onClick={() => void toggleReveal()}>
            {revealed ? 'Hide' : 'Show'}
          </button>
        </td>
        <td>
          {lastScrape === undefined ? (
            <span className="muted">Not yet</span>
          ) : lastScrape.result.status === 'ok' ? (
            <span className="badge active">✓ {formatDateTime(lastScrape.atIso)}</span>
          ) : (
            <span className="badge disabled" title={lastScrape.result.message}>
              ✗ {formatDateTime(lastScrape.atIso)}
            </span>
          )}
          <div>
            <ScrapeButton
              label="Scrape now"
              active={activeCommand}
              now={now}
              confirmation={retryWarning(account.id, lastScrape)}
              onRequest={onScrape}
            />
          </div>
          {needsDeviceTrust(account.companyId) && (
            <TrustDevice command={trustCommand} now={now} onRequest={onTrust} onSubmitCode={onSubmitTrustCode} />
          )}
        </td>
        <td className="actions">
          {company && (
            <button disabled={pending} onClick={() => (editing ? close() : setEditing(true))}>
              {editing ? 'Cancel' : 'Change login'}
            </button>
          )}
          <button
            className="danger"
            disabled={pending}
            onClick={() =>
              window.confirm(`Stop scraping ${account.id}? Its transactions already saved stay.`) && onRemove()
            }
          >
            Remove
          </button>
        </td>
      </tr>
      {editing && company && (
        <tr>
          <td colSpan={5}>
            <form className="form-row" onSubmit={submit} autoComplete="off">
              <LoginFieldInputs company={company} values={values} onChange={setValues} optional />
              <button type="submit" disabled={pending}>
                Save login
              </button>
            </form>
          </td>
        </tr>
      )}
    </>
  );
}
