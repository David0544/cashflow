// English text of the dashboard: the source of truth. he.ts must have the same keys
// (typed Messages), so tsc lists any string missing there. Text with values is a function.

export const en = {
  common: {
    loading: 'Loading…',
    signOut: 'Sign out'
  },
  signIn: {
    signInWithGoogle: 'Sign in with Google'
  },
  noAccess: {
    title: 'No access',
    notAuthorized: (email: string) => `${email} is not authorized to use Cashflow.`
  },
  tabs: {
    home: 'Home',
    transactions: 'Transactions',
    categorization: 'Categorization',
    settings: 'Settings',
    system: 'System'
  },
  shell: {
    versionTitle: 'Dashboard version: commit · build time'
  },
  userMenu: {
    open: 'Account menu',
    roles: { admin: 'Admin', viewer: 'Viewer' },
    language: 'Language',
    languageSaveFailed: 'Could not save the language. Try again.'
  },
  /** Each language's name, written in that language. */
  languageNames: { en: 'English', he: 'עברית' }
};

export type Messages = typeof en;
