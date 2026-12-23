import type { CredentialSummary } from '../../../../functions/src/credentials/api.js';
import type { SystemEvent } from '../../../../functions/src/system/api.js';
import { lastScrapeOf, REVEAL_SECONDS } from '../../admin/credentials-view.js';
import { activeCommandFor, describeLastScrapeAll, latestTrustFor } from '../../admin/commands-view.js';
import type { useCommands } from '../../admin/useCommands.js';
import { AddCredentialForm } from './AddCredentialForm.js';
import { CredentialRow } from './CredentialRow.js';
import { ScrapeButton } from './ScrapeButton.js';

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
 * Settings tab's Account credentials section: the bank and card logins the scraper uses, Scrape all and
 * per-account Scrape now and Trust device (followed live), and the add form.
 */
export function CredentialsSection({ accounts, events, error, pending, add, updateLogin, remove, reveal, commands }: Props) {
  const lastScrapeAll = describeLastScrapeAll(commands.commands);
  return (
    <section>
      <div className="section-header">
        <h2>Account credentials</h2>
        <ScrapeButton
          label="Scrape all"
          active={activeCommandFor(commands.commands, null)}
          now={commands.now}
          onRequest={() => commands.request()}
        />
      </div>
      <p className="muted">
        Logins are stored in Secret Manager and shown masked; Show reveals one for {REVEAL_SECONDS} seconds.
        Changes apply from the next scrape.
      </p>
      {lastScrapeAll && <p className="muted">{lastScrapeAll}</p>}
      {error && <p className="error">{error}</p>}
      {commands.error && <p className="error">{commands.error}</p>}
      {accounts === undefined ? (
        <p className="muted">{pending ? 'Loading…' : ''}</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Bank</th>
                <th>Login</th>
                <th>Last scrape</th>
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
                  onScrape={() => commands.request(account.id)}
                  trustCommand={latestTrustFor(commands.commands, account.id)}
                  onTrust={() => commands.trust(account.id)}
                  onSubmitTrustCode={commands.submitCode}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AddCredentialForm existingIds={accounts?.map((account) => account.id) ?? []} pending={pending} onAdd={add} />
    </section>
  );
}
