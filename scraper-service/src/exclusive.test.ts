import { describe, expect, it } from 'vitest';
import { createExclusive } from './exclusive.js';

describe('createExclusive', () => {
  it('runs tasks one at a time, in call order, even after a failure', async () => {
    const exclusive = createExclusive();
    const order: string[] = [];
    const first = exclusive(async () => {
      await Promise.resolve();
      order.push('first');
      throw new Error('boom');
    });
    const second = exclusive(async () => {
      order.push('second');
      return 2;
    });
    await expect(first).rejects.toThrow('boom');
    await expect(second).resolves.toBe(2);
    expect(order).toEqual(['first', 'second']);
  });

  it('is busy while a task runs or waits, and idle once all ended', async () => {
    const exclusive = createExclusive();
    expect(exclusive.busy()).toBe(false);
    let release!: () => void;
    // Made before the task, which only starts on a later tick.
    const gate = new Promise<void>((resolve) => (release = resolve));
    const running = exclusive(() => gate);
    const waiting = exclusive(async () => {});
    expect(exclusive.busy()).toBe(true);
    release();
    await running;
    await waiting;
    expect(exclusive.busy()).toBe(false);
  });
});
