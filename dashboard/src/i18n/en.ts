// English text of the dashboard: the source of truth. he.ts must have the same keys
// (typed Messages), so tsc lists any string missing there. Text with values is a function.
import { plural } from '../format.js';

export const en = {
  common: {
    loading: 'Loading…',
    signOut: 'Sign out',
    uncategorized: 'Not categorized yet'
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
    categorization: 'Categories',
    settings: 'Settings',
    system: 'System'
  },
  shell: {
    versionTitle: 'Dashboard version: commit · build time'
  },
  home: {
    title: 'Home',
    moneyOut: 'Money out',
    moneyIn: 'Money in',
    net: 'Net',
    summary: (count: number) => `${plural(count, 'transaction')} by purchase date`,
    stillPending: (count: number) => `, ${count} still pending (amounts may change)`,
    leftOutOfTotals: (count: number) => `; ${count} left out of totals (listed below)`,
    spendingByCategory: 'Spending by category',
    noMoneyOut: 'No money out in this range.',
    income: 'Income',
    outgoing: 'Outgoing',
    leftOut: 'Left out of totals',
    noneInRange: 'None in this range.',
    date: 'Date',
    description: 'Description',
    category: 'Category',
    account: 'Account',
    amount: 'Amount',
    pending: 'pending',
    accounts: 'Accounts',
    noAccounts: 'No accounts scraped yet.',
    nextCharge: 'Next charge',
    pendingAmount: 'Pending',
    balance: 'Balance',
    lastUpdated: 'Last updated',
    chargeOn: (day: string) => `on ${day}`,
    stale: 'stale',
    from: 'From',
    to: 'To',
    lastDays: 'Last … days',
    days: 'days',
    daysHint: 'From this many days ago through today: pick 30, 60 or 90, or type a number',
    thisMonth: 'This month',
    lastMonth: 'Last month'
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
