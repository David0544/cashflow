import type { BankAccountSummary } from '../../../../functions/src/bank-accounts/api.js';
import type { SystemEvent } from '../../../../functions/src/system/api.js';
import { lastScrapeOf, REVEAL_SECONDS } from '../../admin/bank-accounts-view.js';
import { AddBankAccountForm } from './AddBankAccountForm.js';
import { BankAccountRow } from './BankAccountRow.js';

interface Props {
  accounts?: BankAccountSummary[];
  /** System history already loaded by AdminScreen; the source of each row's last scrape. */
  events?: SystemEvent[];
  error?: string;
  pending: boolean;
  add: (id: string, companyId: string, credentials: Record<string, string>) => Promise<boolean>;
  updateLogin: (id: string, credentials: Record<string, string>) => Promise<boolean>;
  remove: (id: string) => void;
  reveal: (id: string) => Promise<Record<string, string> | undefined>;
}

/** Admin tab's Bank accounts section: the accounts the scraper logs in to, and the add form. */
export function BankAccountsSection({ accounts, events, error, pending, add, updateLogin, remove, reveal }: Props) {
  return (
    <section>
      <h2>Bank accounts</h2>
      <p className="muted">
        Logins are stored in Secret Manager and shown masked; Show reveals one for {REVEAL_SECONDS} seconds.
        Changes apply from the next scrape.
      </p>
      {error && <p className="error">{error}</p>}
      {accounts === undefined ? (
        <p className="muted">{pending ? 'Loading…' : ''}</p>
      ) : (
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
              <BankAccountRow
                key={account.id}
                account={account}
                lastScrape={lastScrapeOf(events, account.id)}
                pending={pending}
                onUpdateLogin={(credentials) => updateLogin(account.id, credentials)}
                onRemove={() => remove(account.id)}
                onReveal={() => reveal(account.id)}
              />
            ))}
          </tbody>
        </table>
      )}
      <AddBankAccountForm existingIds={accounts?.map((account) => account.id) ?? []} pending={pending} onAdd={add} />
    </section>
  );
}
