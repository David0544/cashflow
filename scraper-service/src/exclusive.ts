/**
 * Returns a runner that executes the functions given to it one at a time, in call order,
 * whether earlier ones succeeded or failed. The scraper shares one between the cron's HTTP
 * endpoint and the command listener, so two scrapes never run at once: Chromium is
 * memory-bound, and two logins to the same bank at once could look like an attack.
 */
export function createExclusive(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}
