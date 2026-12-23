import { useState, type FormEvent } from 'react';
import type { TrustCommand } from '../../../../functions/src/commands/api.js';
import { describeTrust } from '../../admin/commands-view.js';

interface Props {
  /** The account's newest trust command, if any. */
  command?: TrustCommand;
  now: Date;
  /** Each resolves to a message to show, or undefined when it went through. */
  onRequest: () => Promise<string | undefined>;
  onSubmitCode: (commandId: string, code: string) => Promise<string | undefined>;
}

/**
 * Trust device (ADR-017): asks the NAS to log in to the bank, then shows a box for the SMS
 * code the bank sends while the NAS waits for it, and the outcome once it ends.
 */
export function TrustDevice({ command, now, onRequest, onSubmitCode }: Props) {
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [code, setCode] = useState('');
  const view = describeTrust(command, now);

  async function send(action: () => Promise<string | undefined>) {
    setSending(true);
    setMessage(undefined);
    setMessage(await action());
    setSending(false);
  }

  function request() {
    if (
      window.confirm(
        'The NAS will log in to the bank, and the bank will send an SMS code to your phone. ' +
          'Keep this page open to type the code here. Continue?'
      )
    ) {
      void send(onRequest);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (command) {
      void send(async () => {
        const failure = await onSubmitCode(command.id, code);
        if (!failure) {
          setCode('');
        }
        return failure;
      });
    }
  }

  return (
    <div className="scrape">
      {view.kind === 'code' ? (
        <form className="form-row" onSubmit={submit} autoComplete="off">
          <label>
            {view.text}{' '}
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              size={8}
              autoFocus
              value={code}
              onChange={(event) => setCode(event.target.value)}
            />
          </label>
          <button type="submit" disabled={sending || code.trim() === ''}>
            {sending ? 'Sending…' : 'Send code'}
          </button>
        </form>
      ) : (
        view.text && <span className="muted">{view.text}</span>
      )}
      {view.kind === 'idle' && (
        <button disabled={sending} onClick={request}>
          {sending ? 'Sending…' : 'Trust device'}
        </button>
      )}
      {message && <span className="muted">{message}</span>}
    </div>
  );
}
