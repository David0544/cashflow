// Hebrew text of the dashboard; same keys as en.ts.
import type { Messages } from './en.js';

export const he: Messages = {
  common: {
    loading: 'טוען…',
    signOut: 'התנתקות'
  },
  signIn: {
    signInWithGoogle: 'כניסה עם Google'
  },
  noAccess: {
    title: 'אין גישה',
    notAuthorized: (email) => `לחשבון ${email} אין הרשאה להשתמש ב-Cashflow.`
  },
  tabs: {
    home: 'בית',
    transactions: 'תנועות',
    categorization: 'קטגוריות',
    settings: 'הגדרות',
    system: 'מערכת'
  },
  shell: {
    versionTitle: 'גרסת הדשבורד: קומיט · זמן בנייה'
  },
  userMenu: {
    open: 'תפריט חשבון',
    roles: { admin: 'מנהל', viewer: 'צופה' },
    language: 'שפה',
    languageSaveFailed: 'לא ניתן לשמור את השפה. נסו שוב.'
  },
  languageNames: { en: 'English', he: 'עברית' }
};
