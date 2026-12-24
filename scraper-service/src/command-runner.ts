// Runs the commands that functions write to Firestore `commands` (the cloud cannot call the
// NAS, so the scraper listens instead). I/O is injected so the queue rules are unit-tested
// without Firestore; index.ts wires the real calls.
import type {
  FirestoreCommandDoc,
  FirestoreScrapeCommandDoc,
  FirestoreTrustCommandDoc,
  ScrapeTrigger
} from '@finance-lab/shared';
import type { RunScrapeOutcome, ScrapeSelection } from './run-scrape.js';

/** Fields a runner writes to a command of either kind. */
export type CommandUpdate = Partial<Omit<FirestoreScrapeCommandDoc, 'type'>> &
  Partial<Omit<FirestoreTrustCommandDoc, 'type'>>;

export interface CommandRunnerDeps {
  /** Atomically moves a pending command to running; null when it is no longer pending. */
  claim(id: string): Promise<FirestoreCommandDoc | null>;
  update(id: string, fields: CommandUpdate): Promise<void>;
  /** Runs a scrape under the scraper's lock and records it in the history. */
  scrape(selection: ScrapeSelection, trigger: ScrapeTrigger): Promise<RunScrapeOutcome>;
  /** Renews the account's device trust under the scraper's lock (ADR-017). */
  trust(id: string, accountId: string): Promise<void>;
  now(): Date;
}

/** True when a command waited past its deadline, e.g. a "Scrape now" while the NAS was off. */
export function isExpired(command: Pick<FirestoreCommandDoc, 'expiresAtIso'>, now: Date): boolean {
  return command.expiresAtIso !== null && now.getTime() > Date.parse(command.expiresAtIso);
}

/**
 * Queue of pending command ids, worked one at a time. `enqueue` takes the full pending
 * list from every snapshot; ids already queued or running are ignored, and the claim
 * guards against anything else (a command that is no longer pending is skipped).
 */
export function createCommandRunner(deps: CommandRunnerDeps) {
  const queue: string[] = [];
  let current: string | undefined;
  let draining: Promise<void> | undefined;

  async function handle(id: string): Promise<void> {
    const command = await deps.claim(id);
    if (!command) {
      return;
    }
    if (isExpired(command, deps.now())) {
      await deps.update(id, { status: 'expired', finishedAtIso: deps.now().toISOString() });
      return;
    }
    // A trust's step and code mean nothing once it ends; a leftover code is cleared too.
    const ended = command.type === 'trust' ? { step: null, code: null } : {};
    try {
      if (command.type === 'trust') {
        await deps.trust(id, command.accountIds[0]);
        await deps.update(id, { status: 'done', finishedAtIso: deps.now().toISOString(), ...ended });
        return;
      }
      const outcome = await deps.scrape(
        {
          accountIds: command.accountIds,
          skipFreshWithinMs: command.skipFreshWithinMs,
          ...(command.startDateIso && { startDate: new Date(command.startDateIso) })
        },
        command.source
      );
      await deps.update(id, {
        status: 'done',
        finishedAtIso: deps.now().toISOString(),
        results: outcome.results,
        skipped: outcome.skipped
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      await deps.update(id, { status: 'failed', finishedAtIso: deps.now().toISOString(), error: message, ...ended });
    }
  }

  async function drain(): Promise<void> {
    for (let id = queue.shift(); id !== undefined; id = queue.shift()) {
      current = id;
      try {
        await handle(id);
      } catch (err: unknown) {
        // Firestore unreachable: a command not yet claimed stays pending for the next
        // snapshot; one left running is requeued at the next container start.
        console.error(`Command ${id} could not be processed:`, err instanceof Error ? err.message : String(err));
      }
      current = undefined;
    }
  }

  // Starts working unless already working. Ids queued in the moment between the loop's
  // last check and `finally` are picked up by the restart.
  function kick(): void {
    if (!draining) {
      draining = drain().finally(() => {
        draining = undefined;
        if (queue.length > 0) kick();
      });
    }
  }

  return {
    /** Adds pending ids (oldest first) and starts working if idle. */
    enqueue(ids: string[]): void {
      for (const id of ids) {
        if (id !== current && !queue.includes(id)) {
          queue.push(id);
        }
      }
      kick();
    },
    /** Resolves once the queue is empty and nothing runs (for tests and shutdown). */
    async idle(): Promise<void> {
      while (draining) await draining;
    }
  };
}
