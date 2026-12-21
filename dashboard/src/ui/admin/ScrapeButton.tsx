import { useState } from 'react';
import type { ScrapeCommand } from '../../../../functions/src/commands/api.js';
import { describeProgress, isOverdue } from '../../admin/commands-view.js';

interface Props {
  label: string;
  /** The waiting or running command this button covers, if any. */
  active?: ScrapeCommand;
  now: Date;
  /** Question to confirm first; undefined to ask nothing. */
  confirmation?: string;
  /** Resolves to a message to show, or undefined when queued. */
  onRequest: () => Promise<string | undefined>;
}

/**
 * Scrape now / Scrape all. While a command covering it waits or runs, shows its progress
 * instead of the button; an overdue one shows the button again so it can be retried.
 */
export function ScrapeButton({ label, active, now, confirmation, onRequest }: Props) {
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string>();

  async function click() {
    if (confirmation && !window.confirm(confirmation)) {
      return;
    }
    setSending(true);
    setMessage(undefined);
    setMessage(await onRequest());
    setSending(false);
  }

  const showButton = !active || isOverdue(active, now);
  return (
    <span className="scrape">
      {active && <span className="muted">{describeProgress(active, now)}</span>}
      {showButton && (
        <button disabled={sending} onClick={() => void click()}>
          {sending ? 'Sending…' : label}
        </button>
      )}
      {message && <span className="muted">{message}</span>}
    </span>
  );
}
