// Pure display rules for "Scrape now" and "Scrape all". No Firebase or React imports;
// tested in Node.
import type { RequestScrapeResponse, ScrapeCommand } from '../../../functions/src/commands/api.js';
import { formatDateTime } from '../format.js';
import type { LastScrape } from './bank-accounts-view.js';

/** True for a command still waiting for the NAS after its deadline: the NAS is off or down. */
export function isOverdue(command: ScrapeCommand, now: Date): boolean {
  return command.status === 'pending' && command.expiresAtIso !== null && now.getTime() > Date.parse(command.expiresAtIso);
}

/**
 * The newest waiting or running command that covers the account (null: the Scrape all
 * row, which follows only commands for all accounts). Commands are newest first.
 */
export function activeCommandFor(commands: ScrapeCommand[] | undefined, accountId: string | null): ScrapeCommand | undefined {
  return commands?.find(
    (command) =>
      (command.status === 'pending' || command.status === 'running') &&
      (accountId === null
        ? command.accountIds === null
        : command.accountIds === null || command.accountIds.includes(accountId))
  );
}

/** Progress text for an active command. */
export function describeProgress(command: ScrapeCommand, now: Date): string {
  if (command.status === 'running') {
    return 'Scraping…';
  }
  return isOverdue(command, now) ? "The NAS didn't respond" : 'Waiting for the NAS…';
}

/** Message after asking for a scrape; undefined when it was queued (progress shows instead). */
export function describeRequestOutcome(response: RequestScrapeResponse): string | undefined {
  switch (response.outcome) {
    case 'fresh':
      return `Already updated at ${formatDateTime(response.lastSuccessAtIso)}`;
    case 'busy':
      return 'Already waiting or running';
    case 'queued':
      return undefined;
  }
}

/**
 * Question to confirm before retrying an account whose last scrape failed: a wrong password
 * tried again may lock the account at the bank. Undefined when no confirmation is needed.
 */
export function retryWarning(accountId: string, lastScrape: LastScrape | undefined): string | undefined {
  if (lastScrape?.result.status !== 'error') {
    return undefined;
  }
  return (
    `The last scrape of ${accountId} failed at ${formatDateTime(lastScrape.atIso)}: "${lastScrape.result.message}".\n\n` +
    'Retrying with the same login may lock the account at the bank. Did you update the login? Scrape anyway?'
  );
}

/** True when a command that was waiting or running in `before` has finished in `after`. */
export function anyFinished(before: ScrapeCommand[], after: ScrapeCommand[]): boolean {
  const wasActive = new Set(
    before.filter((command) => command.status === 'pending' || command.status === 'running').map((command) => command.id)
  );
  return after.some((command) => wasActive.has(command.id) && command.status !== 'pending' && command.status !== 'running');
}

/**
 * Summary of the newest Scrape all once it finished, e.g. "2 scraped, 1 already up to date".
 * Undefined while one runs or when none finished.
 */
export function describeLastScrapeAll(commands: ScrapeCommand[] | undefined): string | undefined {
  const last = commands?.find((command) => command.accountIds === null);
  if (!last || last.status === 'pending' || last.status === 'running') {
    return undefined;
  }
  const when = formatDateTime(last.finishedAtIso);
  if (last.status === 'expired') {
    return `Scrape all at ${formatDateTime(last.requestedAtIso)}: the NAS didn't respond in time`;
  }
  if (last.status === 'failed') {
    return `Scrape all failed at ${when}: ${last.error ?? 'unknown error'}`;
  }
  const results = Object.values(last.results ?? {});
  const failed = results.filter((result) => result.status === 'error').length;
  const parts = [
    `${results.length - failed} scraped`,
    ...(failed > 0 ? [`${failed} failed`] : []),
    ...((last.skipped ?? []).length > 0 ? [`${last.skipped!.length} already up to date`] : [])
  ];
  return `Scrape all at ${when}: ${parts.join(', ')}`;
}
