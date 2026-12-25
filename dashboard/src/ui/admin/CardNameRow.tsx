import { useEffect, useState } from 'react';
import { DISPLAY_NAME_MAX } from '../../../../functions/src/account-names/api.js';
import type { HomeAccount } from '../../home/home-view.js';
import { useT } from '../../i18n/LanguageProvider.js';

interface Props {
  account: HomeAccount;
  saving: boolean;
  onSave: (name: string) => Promise<boolean>;
}

/** One card: its login and number, and a name field saved with Save or Enter. */
export function CardNameRow({ account, saving, onSave }: Props) {
  const m = useT().settings;
  const saved = account.displayName ?? '';
  const [draft, setDraft] = useState(saved);
  // Follow the stored name when it changes elsewhere (another tab, or this save landing).
  useEffect(() => setDraft(saved), [saved]);
  const changed = draft.trim() !== saved;

  return (
    <tr>
      <td>{account.configId}</td>
      <td className="muted">{account.accountNumber}</td>
      <td>
        <form
          className="form-row"
          onSubmit={(event) => {
            event.preventDefault();
            void onSave(draft);
          }}
        >
          <input
            value={draft}
            maxLength={DISPLAY_NAME_MAX}
            placeholder={m.cardNamePlaceholder}
            disabled={saving}
            onChange={(event) => setDraft(event.target.value)}
          />
          <button type="submit" disabled={!changed || saving}>
            {saving ? m.saving : m.save}
          </button>
        </form>
      </td>
    </tr>
  );
}
