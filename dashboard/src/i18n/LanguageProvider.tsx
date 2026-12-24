import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { en, type Messages } from './en.js';
import { he } from './he.js';
import { directionOf, pickLanguage, type Language } from './language.js';
import { saveLanguage, watchSavedLanguage } from './language-service.js';

const MESSAGES: Record<Language, Messages> = { en, he };
// This browser's copy of the saved language; the server's copy wins once it arrives.
const CACHE_KEY = 'cashflow.language';

interface LanguageState {
  language: Language;
  t: Messages;
  /** Shows the language at once and saves it for the user; rejects if saving failed. */
  setLanguage: (language: Language) => Promise<void>;
}

const LanguageContext = createContext<LanguageState | undefined>(undefined);

/**
 * The dashboard's language for everything below it. Signed out (no uid) it follows this
 * browser; signed in it follows the user's saved language, live. Keeps <html lang dir> in
 * step, so CSS mirrors the layout in Hebrew.
 */
export function LanguageProvider({ uid, children }: { uid?: string; children: ReactNode }) {
  const [language, setShown] = useState(() => pickLanguage(undefined, localStorage.getItem(CACHE_KEY), navigator.languages));

  useEffect(() => {
    if (!uid) {
      return;
    }
    return watchSavedLanguage(
      uid,
      (saved) => setShown((current) => pickLanguage(saved, current, navigator.languages)),
      (error) => console.error('Language listener failed:', error)
    );
  }, [uid]);

  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = directionOf(language);
    localStorage.setItem(CACHE_KEY, language);
  }, [language]);

  const setLanguage = async (next: Language) => {
    const previous = language;
    setShown(next);
    try {
      await saveLanguage(next);
    } catch (error) {
      setShown(previous);
      throw error;
    }
  };

  return <LanguageContext.Provider value={{ language, t: MESSAGES[language], setLanguage }}>{children}</LanguageContext.Provider>;
}

/** The current language, its messages, and the action to change it; only inside LanguageProvider. */
export function useLanguage(): LanguageState {
  const state = useContext(LanguageContext);
  if (!state) {
    throw new Error('useLanguage needs a LanguageProvider above it.');
  }
  return state;
}

/** Shorthand for the current messages: `const t = useT(); t.tabs.home`. */
export const useT = (): Messages => useLanguage().t;
