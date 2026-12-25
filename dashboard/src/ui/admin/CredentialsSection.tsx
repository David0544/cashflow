import { useState } from 'react';
import type { RequestScrapeRequest } from '../../../../functions/src/commands/api.js';
import type { CredentialSummary } from '../../../../functions/src/credentials/api.js';
import type { SystemEvent } from '../../../../functions/src/system/api.js';
import { lastScrapeOf, REVEAL_SECONDS } from '../../admin/credentials-view.js';
import { activeCommandFor, describeLatestScrape, describeTrust, latestTrustFor, trustAccounts } from '../../admin/commands-view.js';
import type { useCommands } from '../../admin/useCommands.js';
import { AddCredentialForm } from './AddCredentialForm.js';
import { CredentialRow } from './CredentialRow.js';
import { ScrapeDialog } from './ScrapeDialog.js';
import { TrustDialog } from './TrustDialog.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  accounts?: CredentialSummary[];
  /** System history already loaded by SettingsScreen; the source of each row's last scrape. */
  events?: SystemEvent[];
  error?: string;
  pending: boolean;
  add: (id: string, companyId: string, credentials: Record<string, string>) => Promise<boolean>;
  updateLogin: (id: string, credentials: Record<string, string>) => Promise<boolean>;
  remove: (id: string) => void;
  reveal: (id: string) => Promise<Record<string, string> | undefined>;
  commands: ReturnType<typeof useCommands>;
}

/**
 * Settings tab's Account credentials section: the bank and card logins the scraper uses,
 * Scrape… and Trust device… (each a dialog that picks the accounts), each row's progress
 * followed live, and the add form.
 */
export function CredentialsSection({ accounts, events, error, pending, add, updateLogin, remove, reveal, commands }: Props) {
  const t = useT();
  const m = t.settings;
  const [dialog, setDialog] = useState<'scrape' | 'trust'>();
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string>();
  const latestScrape = describeLatestScrape(commands.commands, commands.now, m);
  const trustable = trustAccounts(accounts ?? []);
  const trustOf = (accountId: string) => describeTrust(latestTrustFor(commands.commands, accountId), commands.now, m);

  async function send(action: () => Promise<string | undefined>) {
    setDialog(undefined);
    setSending(true);
    setMessage(undefined);
    setMessage(await action());
    setSending(false);
  }

  return (
    <section>
      <div className="section-header">
        <h2>{m.credentials}</h2>
        <span className="scrape">
          <button disabled={sending || !accounts?.length} onClick={() => setDialog('scrape')}>
            {sending ? m.sending : m.scrapeButton}
          </button>
          {trustable.length > 0 && (
            <button disabled={sending} onClick={() => setDialog('trust')}>
              {m.trustButton}
            </button>
          )}
          {message && <span className="muted">{message}</span>}
        </span>
      </div>
      <p className="muted">
        {m.credentialsIntro(REVEAL_SECONDS)}
      </p>
      {latestScrape && <p className="muted">{latestScrape}</p>}
      {error && <p className="error">{error}</p>}
      {commands.error && <p className="error">{commands.error}</p>}
      {accounts === undefined ? (
        <p className="muted">{pending ? t.common.loading : ''}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>{m.name}</th>
                <th>{m.bank}</th>
                <th>{m.login}</th>
                <th>{m.lastScrape}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) => (
                <CredentialRow
                  key={account.id}
                  account={account}
                  lastScrape={lastScrapeOf(events, account.id)}
                  pending={pending}
                  onUpdateLogin={(credentials) => updateLogin(account.id, credentials)}
                  onRemove={() => remove(account.id)}
                  onReveal={() => reveal(account.id)}
                  activeCommand={activeCommandFor(commands.commands, account.id)}
                  now={commands.now}
                  trustCommand={latestTrustFor(commands.commands, account.id)}
                  onSubmitTrustCode={commands.submitCode}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {dialog === 'scrape' && accounts && (
        <ScrapeDialog
          accounts={accounts}
          lastScrapeOf={(accountId) => lastScrapeOf(events, accountId)}
          now={commands.now}
          onScrape={(request: RequestScrapeRequest) => void send(() => commands.request(request))}
          onCancel={() => setDialog(undefined)}
        />
      )}
      {dialog === 'trust' && (
        <TrustDialog
          accounts={trustable}
          trustOf={trustOf}
          onTrust={(accountId) => void send(() => commands.trust(accountId))}
          onCancel={() => setDialog(undefined)}
        />
      )}
      <AddCredentialForm existingIds={accounts?.map((account) => account.id) ?? []} pending={pending} onAdd={add} />
    </section>
  );
}
