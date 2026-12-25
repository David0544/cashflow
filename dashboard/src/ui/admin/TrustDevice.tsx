import { useState, type FormEvent } from 'react';
import type { TrustCommand } from '../../../../functions/src/commands/api.js';
import { describeTrust } from '../../admin/commands-view.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  /** The account's newest trust command, if any. */
  command?: TrustCommand;
  now: Date;
  /** Resolves to a message to show, or undefined when the code went through. */
  onSubmitCode: (commandId: string, code: string) => Promise<string | undefined>;
}

/**
 * An account's device trust (ADR-017), started from Trust device…: its progress, a box for
 * the SMS code the bank sends while the NAS waits for it, and the outcome once it ends.
 */
export function TrustDevice({ command, now, onSubmitCode }: Props) {
  const m = useT().settings;
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState<string>();
  const [code, setCode] = useState('');
  const view = describeTrust(command, now, m);

  async function send(action: () => Promise<string | undefined>) {
    setSending(true);
    setMessage(undefined);
    setMessage(await action());
    setSending(false);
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
            {sending ? m.sending : m.sendCode}
          </button>
        </form>
      ) : (
        view.text && <span className="muted">{view.text}</span>
      )}
      {message && <span className="muted">{message}</span>}
    </div>
  );
}
