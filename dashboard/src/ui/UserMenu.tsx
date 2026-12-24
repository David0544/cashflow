import { useEffect, useRef, useState } from 'react';
import type { SignedInUser } from '../auth/session.js';
import { useLanguage } from '../i18n/LanguageProvider.js';
import { initialsOf, isLanguage } from '../i18n/language.js';
import { LANGUAGES } from '../../../functions/src/preferences/api.js';

interface Props {
  user: SignedInUser;
  onSignOut: () => void;
}

/** The avatar button at the end of the top bar; its menu shows who is signed in, the language, and Sign out. */
export function UserMenu({ user, onSignOut }: Props) {
  const { language, t, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string>();
  const root = useRef<HTMLDivElement>(null);

  // Closes on a click outside the menu or on Escape.
  useEffect(() => {
    if (!open) {
      return;
    }
    const onPointer = (event: PointerEvent) => root.current?.contains(event.target as Node) || setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const pick = async (value: string) => {
    if (!isLanguage(value)) {
      return;
    }
    setError(undefined);
    try {
      await setLanguage(value);
    } catch (caught) {
      console.error('Saving the language failed:', caught);
      setError(t.userMenu.languageSaveFailed);
    }
  };

  return (
    <div className="user-menu" ref={root}>
      <button
        className="avatar"
        aria-label={t.userMenu.open}
        aria-haspopup="menu"
        aria-expanded={open}
        title={user.displayName}
        onClick={() => setOpen(!open)}
      >
        {initialsOf(user.displayName)}
      </button>
      {open && (
        <div className="menu" role="menu">
          <div className="menu-who">
            <strong>{user.displayName}</strong>
            <span className="muted small">{user.email}</span>
            <span className="badge">{t.userMenu.roles[user.role]}</span>
          </div>
          <label className="menu-field">
            <span>{t.userMenu.language}</span>
            <select value={language} onChange={(event) => pick(event.target.value)}>
              {LANGUAGES.map((value) => (
                <option key={value} value={value}>
                  {t.languageNames[value]}
                </option>
              ))}
            </select>
          </label>
          {error && <p className="error small">{error}</p>}
          <button role="menuitem" onClick={onSignOut}>
            {t.common.signOut}
          </button>
        </div>
      )}
    </div>
  );
}
