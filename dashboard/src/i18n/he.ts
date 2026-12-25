// Hebrew text of the dashboard; same keys as en.ts.
import type { Messages } from './en.js';

/** "תנועה אחת" for one, else "<n> תנועות": Hebrew says "one" in words and puts it after the noun. */
const count = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`);

/** "a ו<b>", with a hyphen before a digit ("ו-3 תנועות") and none before a word ("ותנועה אחת"). */
const and = (a: string, b: string) => `${a} ו${/^\d/.test(b) ? '-' : ''}${b}`;

/** Keeps a number like "-1,000" in its order inside Hebrew text (an isolated left-to-right run). */
const ltr = (text: string) => `\u2066${text}\u2069`;

export const he: Messages = {
  common: {
    loading: 'טוען…',
    signOut: 'התנתקות',
    uncategorized: 'טרם סווג',
    cancel: 'ביטול',
    all: 'הכול',
    none: 'ללא',
    notInList: (value) => `${value} (לא ברשימה)`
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
  transactions: {
    title: 'תנועות',
    description: 'תיאור',
    contains: 'מכיל…',
    account: 'חשבון',
    category: 'קטגוריה',
    needsCategory: 'דורש קטגוריה',
    notCategorized: 'לא סווג',
    subCategory: 'תת-קטגוריה',
    pickCategoryFirst: 'בחרו קודם קטגוריה',
    noSubCategory: 'ללא תת-קטגוריה',
    direction: 'כיוון',
    moneyIn: 'הכנסה',
    moneyOut: 'הוצאה',
    amountFrom: 'סכום מ-',
    amountTo: 'סכום עד',
    any: 'הכול',
    amountHint: 'מספר חיובי מתאים לפי הגודל, חיובים וזיכויים כאחד; מספר שלילי משווה סכומים עם הסימן (‎-500 עד ‎-100: חיובים של 100 עד 500)',
    selectionMode: 'מצב בחירה: הקישו על שורות כדי להוסיף או להסיר אותן; "נקה" לסיום.',
    date: 'תאריך',
    amount: 'סכום',
    by: 'מקור',
    sources: { Manual: 'ידני', Rule: 'כלל', AI: 'AI' },
    sourceHints: { Manual: 'נקבע ידנית', Rule: 'מכלל שהגדרתם בעריכת כללים', AI: 'ממפת השמות, שמולאה על ידי ה-AI' },
    edit: 'עריכה',
    editHint: 'פתיחת התנועה: הפרטים, ההערה, הקטגוריה והכלל (או לחיצה כפולה על השורה)',
    shown: (shown, total) => `מוצגות ${shown} מתוך ${total} תנועות`,
    selectedSuffix: (n) => ` · ${n} נבחרו`,
    noteLabel: 'הערה:',

    selected: (n) => `${n} נבחרו`,
    setCategoryPick: 'קביעת קטגוריה…',
    subCategoryPick: 'תת-קטגוריה…',
    subCategoryHint: 'תת-הקטגוריה שתיקבע יחד עם הקטגוריה',
    apply: 'החל',
    applying: 'קובע…',
    applyHint: 'קביעה ידנית של הקטגוריה ותת-הקטגוריה לשורות שנבחרו; סיווג אוטומטי ידלג עליהן אלא אם יאופסו',
    categorize: 'סיווג',
    categorizing: 'מסווג…',
    categorizeHint: 'סיווג השורות שנבחרו כאילו הן חדשות, לפי מפת השמות; שמות שאינם בה נשלחים ל-AI',
    reset: 'איפוס',
    resetting: 'מאפס…',
    resetHint: 'הסרת הקטגוריות מהשורות שנבחרו, כאילו לא סווגו מעולם',
    selectAll: 'בחר הכול',
    selectAllHint: 'בחירת כל השורות המוצגות',
    clear: 'נקה',
    clearHint: 'ניקוי הבחירה, כולל שורות שאינן מוצגות כעת',
    resetThemToo: 'לאפס גם אותן',
    skipThem: 'לדלג עליהן',

    resetManualQuestion: (manual, selected) => {
      const which =
        manual < selected
          ? `ל${manual === 1 ? 'אחת' : `-${manual}`} מתוך ${selected} התנועות שנבחרו`
          : manual === 1
            ? 'לתנועה שנבחרה'
            : `לכל ${manual} התנועות שנבחרו`;
      return `${which} יש קטגוריה שנקבעה ידנית. ${manual === 1 ? 'לאפס גם אותה?' : 'לאפס גם אותן?'}`;
    },
    resetQuestion: (selected, manual) => {
      const lost =
        manual === 0
          ? ''
          : selected === 1
            ? ' יש לה קטגוריה שנקבעה ידנית.'
            : manual === selected
              ? ' לכולן יש קטגוריה שנקבעה ידנית.'
              : ` ל${manual === 1 ? 'אחת' : `-${manual}`} מהן יש קטגוריה שנקבעה ידנית.`;
      return `לאפס ${count(selected, 'תנועה אחת', 'תנועות')} למצב "לא סווג"?${lost} האיסוף הבא יסווג אותן שוב לפי מפת השמות.`;
    },
    resetDone: (n) => `${count(n, 'תנועה אחת אופסה', 'תנועות אופסו')} למצב "לא סווג".`,
    setDone: (n, label) => `${count(n, 'תנועה אחת נקבעה', 'תנועות נקבעו')} ל-${label}.`,

    runCategorized: (n) => `${n} סווגו`,
    runNewNamesFrom: (names, model) => `${count(names, 'שם חדש אחד', 'שמות חדשים')} מ-${model}`,
    runFromMap: (n) => `${n} ממפת השמות`,
    runByModel: (n, model, names) => `, ${n} על ידי ${model} (${count(names, 'שם חדש אחד', 'שמות חדשים')})`,
    runNeedCategory: (n) => (n === 1 ? 'אחת דורשת קטגוריה' : `${n} דורשות קטגוריה`),
    runChanged: (n) => `${n} השתנו`,
    runSummary: (n, sources) => `${count(n, 'תנועה אחת סווגה', 'תנועות סווגו')}: ${sources}`,
    runFailed: (names) => `${count(names, 'שם אחד נכשל', 'שמות נכשלו')}; הריצו שוב כדי לנסות שוב`,

    transaction: 'תנועה',
    chargeDate: 'תאריך חיוב',
    originalAmount: 'סכום מקורי',
    memo: 'פירוט',
    status: 'סטטוס',
    pending: 'בהמתנה (הסכום עשוי להשתנות)',
    completed: 'הושלמה',
    type: 'סוג',
    note: 'הערה',
    noteHint: 'לתנועה זו בלבד; השאירו ריק אם אין.',
    ownCategory: 'הקטגוריה של תנועה זו',
    ownCategoryHint: 'נקבעת ידנית לתנועה זו בלבד (מוצגת כ"ידני"); סיווג אוטומטי ידלג עליה אלא אם תאופס.',
    choose: 'בחרו…',
    ruleForName: 'כלל לשם זה',
    noRule: 'לתנועה זו אין תיאור, ולכן אין לה כלל.',
    save: 'שמירה',
    saveWithRule: (n) => `שמירה (כלל: ${count(n, 'תנועה אחת', 'תנועות')})`,

    savedRule: (n) => `כלל (${count(n, 'תנועה אחת', 'תנועות')})`,
    savedCategory: 'קטגוריה',
    savedNote: 'הערה',
    removedNote: 'ההערה הוסרה',
    parts: { rule: 'הכלל', category: 'הקטגוריה', note: 'ההערה' },
    nothingToSave: 'אין מה לשמור.',
    saved: (parts) => `נשמר: ${parts}.`,
    partialSave: (saved, failed, reason) => (saved ? `נשמר: ${saved}, אבל שמירת ${failed} נכשלה: ${reason}` : `שמירת ${failed} נכשלה: ${reason}`)
  },
  rules: {
    sources: { none: 'לא במפה', you: 'ידני', ai: 'AI' },
    intro: 'הכלל של השם קובע את הקטגוריה של התנועות שלו. שינויים חלים על תנועות חדשות; "החל על" מעדכן גם תנועות קיימות.',
    rule: 'כלל',
    notInMap: '— לא במפה —',
    remove: 'הסרה מהמפה (לשאול שוב את ה-AI)',
    ask: 'לשאול בכל פעם',
    subCategory: 'תת-קטגוריה',
    applyTo: 'החל על',
    future: 'עתידיות בלבד',
    thisTransaction: '+ תנועה זו',
    history: (n) => `+ כל ההיסטוריה (${n})`,
    overrideManual: (n) => `דריסת ידני (${n})`,
    overrideHint: 'להחליף גם קטגוריות שנקבעו ידנית בתנועות של שם זה',
    addCondition: '+ תנאי',
    memoContains: 'הפירוט מכיל',
    memoPlaceholder: 'טקסט, או כמה: א, ב',
    memoHint: 'מופרד בפסיקים: התנאי מתקיים כשהפירוט מכיל אחד מהם',
    amount: 'סכום',
    amountHint: 'כמו מסנן הסכום: 1000 מתאים ל-1,000 בהכנסה או בהוצאה; גבול שלילי (‎-1000) משווה סכומים עם הסימן. אותו "מ-" ו"עד": בדיוק הסכום הזה.',
    from: 'מ-',
    to: 'עד',
    amountFrom: 'סכום מ-',
    amountTo: 'סכום עד',
    category: 'קטגוריה',
    categoryPick: 'קטגוריה…',
    removeCondition: 'הסרת התנאי',
    arrow: '←',
    problems: {
      amountNotNumber: 'הסכום בתנאי חייב להיות מספר.',
      incomplete: 'כל תנאי צריך קטגוריה, וגם טקסט פירוט, סכום או שניהם.',
      rangeReversed: 'טווח הסכום בתנאי מתחיל מעל סופו.',
      needsNameRule: 'בחרו גם כלל לשם: הוא חל כשאף תנאי לא מתקיים.'
    },
    editRule: 'עריכת כלל',
    createRule: 'יצירת כלל',
    apply: (n) => `החל (${count(n, 'תנועה אחת', 'תנועות')})`,
    saved: (names, updated) => `${count(names, 'כלל אחד נשמר', 'כללים נשמרו')}; ${count(updated, 'תנועה אחת עודכנה', 'תנועות עודכנו')}.`,
    describe: {
      memoHas: (texts) => `הפירוט מכיל ${texts}`,
      or: ' או ',
      // Hebrew joins "and" to the next word: "וסכום".
      and: ' ו',
      amount: (amount) => `סכום ${ltr(amount)}`,
      amountRange: (from, to) => `סכום ${ltr(from)} עד ${ltr(to)}`,
      amountFrom: (from) => `סכום מ-${ltr(from)}`,
      amountUpTo: (to) => `סכום עד ${ltr(to)}`
    }
  },
  categorization: {
    title: 'סיווג',
    categories: 'קטגוריות',
    addCategory: 'הוספת קטגוריה',
    hide: 'הסתרה',
    show: 'הצגה',
    saving: 'שומר…',
    category: 'קטגוריה',
    subCategories: 'תתי-קטגוריות',
    rules: 'כללים',
    transactions: 'תנועות',
    showAllRules: 'הצגת הכללים של כל הקטגוריות',
    showRulesOf: (label) => `הצגת הכללים של ${label} בלבד`,
    notInTotals: 'לא בסיכומים',
    notInTotalsHint: 'מסך הבית לא סופר אותה באף סיכום, וה-AI אף פעם לא בוחר בה',
    edit: 'עריכה',
    editCategoryHint: (label) => `שינוי השם או התיאור של ${label}, הוספת תת-קטגוריה או הסרה`,
    subChipHint: (listed, rules, transactions) =>
      `${listed ? '' : 'לא ברשימה · '}${count(rules, 'כלל אחד', 'כללים')} · ${count(transactions, 'תנועה אחת', 'תנועות')}. לחיצה להעברה או להסרה.`,
    ruleCounts: (names, byYou) => `${count(names, 'שם אחד', 'שמות')} · ידניים: ${byYou}`,
    name: 'שם',
    contains: 'מכיל…',
    setBy: 'מקור',
    rule: 'כלל',
    subCategory: 'תת-קטגוריה',
    pickCategoryFirst: 'בחרו קודם קטגוריה',
    noSubCategory: 'ללא תת-קטגוריה',
    savingRule: 'שומר את הכלל…',
    manual: 'ידני',
    editRuleHint: 'עריכת הכלל של שם זה',
    shown: (shown, total) => `מוצגים ${shown} מתוך ${total} שמות`,
    editTitle: (label) => `עריכת ${label}`,
    englishName: 'שם באנגלית',
    hebrewName: 'שם בעברית',
    optional: '(רשות)',
    description: 'תיאור',
    descriptionHintAi: '(ה-AI קורא אותו כדי להחליט מה שייך לכאן)',
    descriptionHintNote: '(הערה בשבילכם: ה-AI אף פעם לא בוחר בקטגוריה הזו)',
    save: 'שמירה',
    addSubCategory: 'הוספת תת-קטגוריה',
    subPlaceholder: 'למשל Fast food',
    add: 'הוספה',
    removeCategory: 'הסרת קטגוריה',
    removeHint: (label) => `הסרת ${label} מהרשימה`,
    removeConfirm: (label) => `להסיר את ${label}?`,
    close: 'סגירה',
    fallbackStays: 'ה-AI משתמש בה כששום דבר אחר לא מתאים, ולכן היא נשארת.',
    inUse: (rules, transactions) =>
      `${and(count(rules, 'כלל אחד', 'כללים'), count(transactions, 'תנועה אחת', 'תנועות'))} משתמשים בה: העבירו אותם קודם לקטגוריה אחרת.`,
    newTitle: 'הוספת קטגוריה',
    newPlaceholder: 'למשל Pets',
    descriptionPlaceholder: 'למשל: אוכל לחיות, וטרינר, חנויות חיות',
    leaveOut: 'לא לכלול בסיכומים',
    leaveOutHint:
      'לכסף שהעברתם בין החשבונות שלכם, או ששילמתם עבור מישהו שהחזיר לכם. מסך הבית לא סופר אותה באף סיכום, וה-AI אף פעם לא בוחר בקטגוריה הזו: רק אתם קובעים אותה, ידנית או עם כלל.',
    subTitle: (label) => `תת-קטגוריה ${label}`,
    usedBy: (rules, transactions) => `${and(count(rules, 'כלל אחד', 'כללים'), count(transactions, 'תנועה אחת', 'תנועות'))} משתמשים בה.`,
    notListed: ' לא ברשימה: העבירו את הכללים והתנועות שלה לתת-קטגוריה שברשימה.',
    rename: 'שינוי שם',
    moveTo: 'העברה אל',
    moveHint: 'העברת כל הכללים והתנועות של תת-קטגוריה זו',
    move: (items) => `העברת ${count(items, 'פריט אחד', 'פריטים')}`,
    remove: 'הסרה',
    removeSubHint: 'הסרה מהרשימה',
    removedSub: (sub) => `"${sub}" הוסרה.`,
    addedSub: (sub) => `"${sub}" נוספה.`,
    renamed: (label) => `השם שונה ל-"${label}".`,
    savedCategory: (label) => `${label} נשמרה.`,
    addedCategory: (label) => `${label} נוספה.`,
    removedCategory: 'הקטגוריה הוסרה.',
    moved: (rules, transactions, from, to) =>
      `${and(count(rules, 'כלל אחד', 'כללים'), count(transactions, 'תנועה אחת', 'תנועות'))} הועברו מ-"${from}" אל ${to === null ? 'ללא תת-קטגוריה' : `"${to}"`}.`
  },
  userMenu: {
    open: 'תפריט חשבון',
    roles: { admin: 'מנהל', viewer: 'צופה' },
    language: 'שפה',
    languageSaveFailed: 'לא ניתן לשמור את השפה. נסו שוב.'
  },
  languageNames: { en: 'English', he: 'עברית' }
};
