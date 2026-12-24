// Hebrew text of the dashboard; same keys as en.ts.
import type { Messages } from './en.js';

export const he: Messages = {
  common: {
    loading: 'טוען…',
    signOut: 'התנתקות',
    uncategorized: 'טרם סווג'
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
  home: {
    title: 'בית',
    moneyOut: 'הוצאות',
    moneyIn: 'הכנסות',
    net: 'נטו',
    summary: (count) => `${count === 1 ? 'תנועה אחת' : `${count} תנועות`} לפי תאריך רכישה`,
    stillPending: (count) => `, ${count === 1 ? 'אחת' : count} עדיין בהמתנה (הסכומים עשויים להשתנות)`,
    leftOutOfTotals: (count) => `; ${count === 1 ? 'אחת' : count} לא נכללות בסיכומים (מפורטות למטה)`,
    spendingByCategory: 'הוצאות לפי קטגוריה',
    noMoneyOut: 'אין הוצאות בטווח הזה.',
    income: 'הכנסות',
    outgoing: 'הוצאות',
    leftOut: 'לא נכלל בסיכומים',
    noneInRange: 'אין בטווח הזה.',
    date: 'תאריך',
    description: 'תיאור',
    category: 'קטגוריה',
    account: 'חשבון',
    amount: 'סכום',
    pending: 'בהמתנה',
    accounts: 'חשבונות',
    noAccounts: 'עדיין לא נאספו חשבונות.',
    nextCharge: 'החיוב הבא',
    pendingAmount: 'בהמתנה',
    balance: 'יתרה',
    lastUpdated: 'עודכן לאחרונה',
    chargeOn: (day) => `ב-${day}`,
    stale: 'לא עדכני',
    from: 'מתאריך',
    to: 'עד תאריך',
    lastDays: 'ב-… הימים האחרונים',
    days: 'ימים',
    daysHint: 'מלפני מספר הימים הזה ועד היום: בחרו 30, 60 או 90, או הקלידו מספר',
    thisMonth: 'החודש',
    lastMonth: 'החודש שעבר'
  },
  userMenu: {
    open: 'תפריט חשבון',
    roles: { admin: 'מנהל', viewer: 'צופה' },
    language: 'שפה',
    languageSaveFailed: 'לא ניתן לשמור את השפה. נסו שוב.'
  },
  languageNames: { en: 'English', he: 'עברית' }
};
