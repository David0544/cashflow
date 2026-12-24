import type { FirestoreScrapeCommandDoc, FirestoreTrustCommandDoc } from '@finance-lab/shared';
import { describe, expect, it, vi } from 'vitest';
import { createCommandRunner, isExpired, type CommandRunnerDeps, type CommandUpdate } from './command-runner.js';
import { createExclusive } from './exclusive.js';

const NOW = new Date('2026-12-21T10:00:00.000Z');

function command(overrides: Partial<FirestoreScrapeCommandDoc> = {}): FirestoreScrapeCommandDoc {
  return {
    type: 'scrape',
    accountIds: ['max_card'],
    source: 'manual',
    requestedBy: 'admin-uid',
    requestedAtIso: '2026-12-21T09:59:00.000Z',
    status: 'running',
    startedAtIso: NOW.toISOString(),
    finishedAtIso: null,
    results: null,
    skipFreshWithinMs: 900_000,
    expiresAtIso: '2026-12-21T10:09:00.000Z',
    skipped: null,
    error: null,
    ...overrides
  };
}

function trustCommand(overrides: Partial<FirestoreTrustCommandDoc> = {}): FirestoreTrustCommandDoc {
  return {
    type: 'trust',
    accountIds: ['poalim'],
    source: 'manual',
    requestedBy: 'admin-uid',
    requestedAtIso: '2026-12-21T09:59:00.000Z',
    status: 'running',
    startedAtIso: NOW.toISOString(),
    finishedAtIso: null,
    expiresAtIso: '2026-12-21T10:09:00.000Z',
    step: 'logging-in',
    code: null,
    codeRefused: false,
    error: null,
    ...overrides
  };
}

function deps(overrides: Partial<CommandRunnerDeps> = {}) {
  const updates: Array<[string, CommandUpdate]> = [];
  const d: CommandRunnerDeps = {
    claim: vi.fn(async () => command()),
    update: vi.fn(async (id, fields) => {
      updates.push([id, fields]);
    }),
    scrape: vi.fn(async () => ({ results: { max_card: { status: 'error' as const, message: 'bad password' } }, skipped: [] })),
    trust: vi.fn(async () => {}),
    now: () => NOW,
    ...overrides
  };
  return { d, updates };
}

describe('isExpired', () => {
  it('is true only past a set deadline', () => {
    expect(isExpired({ expiresAtIso: '2026-12-21T09:59:59.000Z' }, NOW)).toBe(true);
    expect(isExpired({ expiresAtIso: '2026-12-21T10:00:01.000Z' }, NOW)).toBe(false);
    expect(isExpired({ expiresAtIso: null }, NOW)).toBe(false);
  });
});

describe('createCommandRunner', () => {
  it('passes a chosen start date to the scrape', async () => {
    const { d } = deps({ claim: vi.fn(async () => command({ startDateIso: '2026-11-01T00:00:00.000Z', skipFreshWithinMs: 0 })) });
    const runner = createCommandRunner(d);
    runner.enqueue(['c1']);
    await runner.idle();
    expect(d.scrape).toHaveBeenCalledWith(
      { accountIds: ['max_card'], skipFreshWithinMs: 0, startDate: new Date('2026-11-01T00:00:00.000Z') },
      'manual'
    );
  });

  it('scrapes what the command asks and stores the outcome as done', async () => {
    const { d, updates } = deps();
    const runner = createCommandRunner(d);
    runner.enqueue(['c1']);
    await runner.idle();
    expect(d.scrape).toHaveBeenCalledWith({ accountIds: ['max_card'], skipFreshWithinMs: 900_000 }, 'manual');
    expect(vi.mocked(d.scrape).mock.calls[0][0]).not.toHaveProperty('startDate');
    // A failed bank login is a per-account result; the command itself is done.
    expect(updates).toEqual([
      [
        'c1',
        {
          status: 'done',
          finishedAtIso: NOW.toISOString(),
          results: { max_card: { status: 'error', message: 'bad password' } },
          skipped: []
        }
      ]
    ]);
  });

  it('marks the command failed when the whole scrape throws', async () => {
    const { d, updates } = deps({ scrape: vi.fn(async () => Promise.reject(new Error('Secret not found'))) });
    const runner = createCommandRunner(d);
    runner.enqueue(['c1']);
    await runner.idle();
    expect(updates[0][1]).toMatchObject({ status: 'failed', error: 'Secret not found' });
  });

  it('expires a command that waited past its deadline without scraping', async () => {
    const { d, updates } = deps({ claim: vi.fn(async () => command({ expiresAtIso: '2026-12-21T09:00:00.000Z' })) });
    const runner = createCommandRunner(d);
    runner.enqueue(['c1']);
    await runner.idle();
    expect(d.scrape).not.toHaveBeenCalled();
    expect(updates[0][1]).toMatchObject({ status: 'expired' });
  });

  it('skips a command that is no longer pending', async () => {
    const { d, updates } = deps({ claim: vi.fn(async () => null) });
    const runner = createCommandRunner(d);
    runner.enqueue(['c1']);
    await runner.idle();
    expect(d.scrape).not.toHaveBeenCalled();
    expect(updates).toEqual([]);
  });

  it('works one command at a time, in order, ignoring repeats from later snapshots', async () => {
    const order: string[] = [];
    const { d } = deps({
      claim: vi.fn(async (id: string) => {
        order.push(id);
        return command();
      })
    });
    const runner = createCommandRunner(d);
    runner.enqueue(['c1', 'c2']);
    runner.enqueue(['c1', 'c2', 'c3']);
    await runner.idle();
    expect(order).toEqual(['c1', 'c2', 'c3']);
  });

  it('keeps going after a command fails to process', async () => {
    const { d } = deps({
      claim: vi.fn(async (id: string) => {
        if (id === 'c1') throw new Error('Firestore unavailable');
        return command();
      })
    });
    const runner = createCommandRunner(d);
    runner.enqueue(['c1', 'c2']);
    await runner.idle();
    expect(d.scrape).toHaveBeenCalledTimes(1);
  });
});

describe('createExclusive', () => {
  it('runs tasks one at a time, even after a failure', async () => {
    const exclusive = createExclusive();
    const events: string[] = [];
    const task = (name: string, fail = false) => async () => {
      events.push(`${name} start`);
      await new Promise((resolve) => setTimeout(resolve, 5));
      events.push(`${name} end`);
      if (fail) throw new Error(name);
    };
    const first = exclusive(task('a', true));
    const second = exclusive(task('b'));
    await expect(first).rejects.toThrow('a');
    await second;
    expect(events).toEqual(['a start', 'a end', 'b start', 'b end']);
  });
});

describe('createCommandRunner with trust commands', () => {
  it('renews the device trust of a trust command, without scraping, and ends its step', async () => {
    const { d, updates } = deps({ claim: vi.fn(async () => trustCommand()) });
    const runner = createCommandRunner(d);
    runner.enqueue(['t1']);
    await runner.idle();
    expect(d.trust).toHaveBeenCalledWith('t1', 'poalim');
    expect(d.scrape).not.toHaveBeenCalled();
    expect(updates).toEqual([['t1', { status: 'done', finishedAtIso: NOW.toISOString(), step: null, code: null }]]);
  });

  it('marks a trust failed with the reason, and clears any code left', async () => {
    const { d, updates } = deps({
      claim: vi.fn(async () => trustCommand()),
      trust: vi.fn(async () => Promise.reject(new Error('No SMS code was entered within 5 minutes')))
    });
    const runner = createCommandRunner(d);
    runner.enqueue(['t1']);
    await runner.idle();
    expect(updates).toEqual([
      [
        't1',
        {
          status: 'failed',
          finishedAtIso: NOW.toISOString(),
          error: 'No SMS code was entered within 5 minutes',
          step: null,
          code: null
        }
      ]
    ]);
  });

  it('expires a trust the NAS picked up too late, without logging in to the bank', async () => {
    const { d, updates } = deps({ claim: vi.fn(async () => trustCommand({ expiresAtIso: '2026-12-21T09:00:00.000Z' })) });
    const runner = createCommandRunner(d);
    runner.enqueue(['t1']);
    await runner.idle();
    expect(d.trust).not.toHaveBeenCalled();
    expect(updates[0][1]).toMatchObject({ status: 'expired' });
  });
});
