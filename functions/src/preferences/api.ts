// Contract of the per-user preferences, shared with the dashboard (dashboard/src/i18n
// imports it). Kept free of imports so either side can compile it.

/** Languages the dashboard speaks; Hebrew shows right-to-left. */
export const LANGUAGES = ['en', 'he'] as const;
export type Language = (typeof LANGUAGES)[number];

/** `user_settings/{uid}`: the user reads their own; only setLanguage writes it. */
export interface UserSettingsDoc {
  language?: Language;
}

export const USER_SETTINGS_COLLECTION = 'user_settings';

export interface SetLanguageRequest {
  language: Language;
}

export const PREFERENCE_FUNCTIONS = {
  setLanguage: 'setLanguage'
} as const;
