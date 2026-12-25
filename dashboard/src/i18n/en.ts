// English text of the dashboard: the source of truth. he.ts must have the same keys
// (typed Messages), so tsc lists any string missing there. Text with values is a function.
import { plural } from '../format.js';

export const en = {
  common: {
    loading: 'Loading…',
    signOut: 'Sign out',
    uncategorized: 'Not categorized yet',
    cancel: 'Cancel',
    all: 'All',
    none: 'None',
    notInList: (value: string) => `${value} (not in list)`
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
  transactions: {
    title: 'Transactions',
    description: 'Description',
    contains: 'contains…',
    account: 'Account',
    category: 'Category',
    needsCategory: 'Needs category',
    notCategorized: 'Not categorized',
    subCategory: 'Sub-category',
    pickCategoryFirst: 'Pick a category first',
    noSubCategory: 'No sub-category',
    direction: 'Direction',
    moneyIn: 'Money in',
    moneyOut: 'Money out',
    amountFrom: 'Amount from',
    amountTo: 'Amount to',
    any: 'any',
    amountHint:
      'Positive numbers match by size, charges and refunds alike; a negative number compares amounts with their sign (-500 to -100: charges of 100 to 500)',
    selectionMode: 'Selection mode: tap rows to add or remove them; Clear to finish.',
    date: 'Date',
    amount: 'Amount',
    by: 'By',
    sources: { Manual: 'Manual', Rule: 'Rule', AI: 'AI' },
    sourceHints: { Manual: 'Set manually', Rule: 'From a rule you set in Edit rules', AI: 'From the name map, filled by the AI' },
    edit: 'Edit',
    editHint: 'Open this transaction: its details, note, category and rule (or double-click the row)',
    shown: (shown: number, total: number) => `${shown} of ${total} transactions shown`,
    selectedSuffix: (count: number) => ` · ${count} selected`,
    noteLabel: 'Note:',

    // The selection bar (admins).
    selected: (count: number) => `${count} selected`,
    setCategoryPick: 'Set category…',
    subCategoryPick: 'Sub-category…',
    subCategoryHint: 'The sub-category to set with the category',
    apply: 'Apply',
    applying: 'Setting…',
    applyHint: 'Set the selected rows to this category and sub-category manually; categorizing skips them unless reset',
    categorize: 'Categorize',
    categorizing: 'Categorizing…',
    categorizeHint: 'Categorize the selected rows as if new, from the name map; names not in it go to the AI',
    reset: 'Reset',
    resetting: 'Resetting…',
    resetHint: "Remove the selected rows' categories, as if never categorized",
    selectAll: 'Select all',
    selectAllHint: 'Select every row shown',
    clear: 'Clear',
    clearHint: 'Clear the selection, including rows not shown now',
    resetThemToo: 'Reset them too',
    skipThem: 'Skip them',

    // What Categorize asks when some selected rows were set by hand.
    resetManualQuestion: (manual: number, selected: number) => {
      const which =
        manual < selected ? `${manual} of the ${plural(selected, 'selected transaction')}` : manual === 1 ? 'The selected transaction' : `All ${manual} selected transactions`;
      const [have, them] = manual === 1 ? ['has', 'it'] : ['have', 'them'];
      return `${which} ${have} a category set manually. Reset ${them} too?`;
    },
    // What Reset asks.
    resetQuestion: (selected: number, manual: number) => {
      const who = manual === selected && manual > 1 ? 'All of them' : String(manual);
      const lost = manual === 0 ? '' : ` ${who} ${manual === 1 ? 'has' : 'have'} a category set manually.`;
      return `Reset ${plural(selected, 'transaction')} to not categorized?${lost} The next scrape categorizes them again from the name map.`;
    },
    resetDone: (count: number) => `${plural(count, 'transaction')} reset to not categorized.`,
    setDone: (count: number, label: string) => `${plural(count, 'transaction')} set to ${label}.`,

    // A categorization run's result, in parts joined by "; ".
    runCategorized: (count: number) => `${count} categorized`,
    runNewNamesFrom: (names: number, model: string) => `${plural(names, 'new name')} from ${model}`,
    runFromMap: (count: number) => `${count} from the name map`,
    runByModel: (count: number, model: string, names: number) => `, ${count} by ${model} (${plural(names, 'new name')})`,
    runNeedCategory: (count: number) => `${count} ${count === 1 ? 'needs' : 'need'} a category`,
    runChanged: (count: number) => `${count} changed`,
    runSummary: (count: number, sources: string) => `${plural(count, 'transaction')} categorized: ${sources}`,
    runFailed: (names: number) => `${plural(names, 'name')} failed; run again to retry`,

    // The transaction dialog.
    transaction: 'Transaction',
    chargeDate: 'Charge date',
    originalAmount: 'Original amount',
    memo: 'Memo',
    status: 'Status',
    pending: 'Pending (amount may change)',
    completed: 'Completed',
    type: 'Type',
    note: 'Note',
    noteHint: 'For this transaction only; leave empty for none.',
    ownCategory: 'Category of this transaction',
    ownCategoryHint: 'Set by hand on this transaction only (shown as Manual); categorizing skips it unless it is reset.',
    choose: 'Choose…',
    ruleForName: 'Rule for this name',
    noRule: 'This transaction has no description, so it has no rule.',
    save: 'Save',
    saveWithRule: (count: number) => `Save (rule: ${plural(count, 'transaction')})`,

    // What Save reports.
    savedRule: (count: number) => `rule (${plural(count, 'transaction')})`,
    savedCategory: 'category',
    savedNote: 'note',
    removedNote: 'note removed',
    parts: { rule: 'rule', category: 'category', note: 'note' },
    nothingToSave: 'Nothing to save.',
    saved: (parts: string) => `Saved: ${parts}.`,
    partialSave: (saved: string, failed: string, reason: string) =>
      saved ? `Saved ${saved}, but saving the ${failed} failed: ${reason}` : `Saving the ${failed} failed: ${reason}`
  },
  /** A name's rule (RuleSection): in the transaction dialog and the Categories tab. */
  rules: {
    sources: { none: 'Not in map', you: 'You', ai: 'AI' },
    intro: 'The name\'s rule decides the category of its transactions. Changes apply to new transactions; "Apply to" also updates existing ones.',
    rule: 'Rule',
    notInMap: '— not in map —',
    remove: 'Remove from map (ask the AI again)',
    ask: 'Ask each time',
    subCategory: 'Sub-category',
    applyTo: 'Apply to',
    future: 'Future only',
    thisTransaction: '+ this transaction',
    history: (count: number) => `+ all history (${count})`,
    overrideManual: (count: number) => `Override manual (${count})`,
    overrideHint: "Also replace categories set by hand on this name's transactions",
    addCondition: '+ condition',
    memoContains: 'Memo contains',
    memoPlaceholder: 'text, or several: a, b',
    memoHint: 'Comma-separated: the condition holds when the memo contains any of them',
    amount: 'Amount',
    amountHint:
      'As the Amount filter: 1000 matches 1,000 in or out; a negative bound (-1000) compares signed amounts. Same from and to: exactly that amount.',
    from: 'from',
    to: 'to',
    amountFrom: 'Amount from',
    amountTo: 'Amount to',
    category: 'Category',
    categoryPick: 'Category…',
    removeCondition: 'Remove this condition',
    /** Points from a condition to its category, in reading direction. */
    arrow: '→',
    problems: {
      amountNotNumber: "A condition's amount must be a number.",
      incomplete: 'Each condition needs a category and memo text, an amount, or both.',
      rangeReversed: "A condition's amount range starts above its end.",
      needsNameRule: 'Pick a rule for the name too: it applies when no condition matches.'
    },
    editRule: 'Edit rule',
    createRule: 'Create rule',
    apply: (count: number) => `Apply (${count} ${count === 1 ? 'transaction' : 'transactions'})`,
    saved: (names: number, updated: number) => `${plural(names, 'rule')} saved; ${plural(updated, 'transaction')} updated.`,
    /** A condition as text: the parts are joined, capitalized, then "→ category". */
    describe: {
      memoHas: (texts: string) => `memo has ${texts}`,
      or: ' or ',
      and: ' and ',
      amount: (amount: string) => `amount ${amount}`,
      amountRange: (from: string, to: string) => `amount ${from} to ${to}`,
      amountFrom: (from: string) => `amount from ${from}`,
      amountUpTo: (to: string) => `amount up to ${to}`
    }
  },
  categorization: {
    title: 'Categorization',
    categories: 'Categories',
    addCategory: 'Add category',
    hide: 'Hide',
    show: 'Show',
    saving: 'Saving…',
    category: 'Category',
    subCategories: 'Sub-categories',
    rules: 'Rules',
    transactions: 'Transactions',
    showAllRules: 'Show the rules of every category',
    showRulesOf: (label: string) => `Show only the rules of ${label}`,
    notInTotals: 'not in totals',
    notInTotalsHint: 'Home counts it in no total, and the AI never picks it',
    edit: 'Edit',
    editCategoryHint: (label: string) => `Rename ${label}, change its description, add a sub-category, or remove it`,
    subChipHint: (listed: boolean, rules: number, transactions: number) =>
      `${listed ? '' : 'Not in the list · '}${rules} rules · ${transactions} transactions. Click to move or remove.`,
    ruleCounts: (names: number, byYou: number) => `${names} names · ${byYou} set by you`,
    name: 'Name',
    contains: 'contains…',
    setBy: 'Set by',
    rule: 'Rule',
    subCategory: 'Sub-category',
    pickCategoryFirst: 'Pick a category first',
    noSubCategory: 'No sub-category',
    savingRule: 'Saving the rule…',
    manual: 'Manual',
    editRuleHint: "Edit this name's rule",
    shown: (shown: number, total: number) => `${shown} of ${total} names shown`,
    // The category dialogs.
    editTitle: (label: string) => `Edit ${label}`,
    /** The name field beside the Hebrew one. */
    englishName: 'Name',
    hebrewName: 'Hebrew name',
    optional: '(optional)',
    description: 'Description',
    descriptionHintAi: '(the AI reads it to decide what belongs here)',
    descriptionHintNote: '(a note for you: the AI never picks this category)',
    save: 'Save',
    addSubCategory: 'Add a sub-category',
    subPlaceholder: 'e.g. Fast food',
    add: 'Add',
    removeCategory: 'Remove category',
    removeHint: (label: string) => `Remove ${label} from the list`,
    removeConfirm: (label: string) => `Remove ${label}?`,
    close: 'Close',
    fallbackStays: 'The AI uses it when nothing else fits, so it stays.',
    inUse: (rules: number, transactions: number) =>
      `Used by ${plural(rules, 'rule')} and ${plural(transactions, 'transaction')}: move them to another category first.`,
    newTitle: 'Add a category',
    newPlaceholder: 'e.g. Pets',
    descriptionPlaceholder: 'e.g. pet food, vets, pet shops',
    leaveOut: 'Leave out of totals',
    leaveOutHint:
      'For money moved between your own accounts, or paid for someone who paid you back. Home counts it in no total, and the AI never picks this category: only you set it, by hand or with a rule.',
    subTitle: (label: string) => `Sub-category ${label}`,
    usedBy: (rules: number, transactions: number) => `Used by ${plural(rules, 'rule')} and ${plural(transactions, 'transaction')}.`,
    notListed: ' Not in the list: move its rules and transactions to a listed one.',
    rename: 'Rename',
    moveTo: 'Move to',
    moveHint: 'Re-assign every rule and transaction of this sub-category',
    move: (items: number) => `Move ${plural(items, 'item')}`,
    remove: 'Remove',
    removeSubHint: 'Remove it from the list',
    // What an edit did.
    removedSub: (sub: string) => `"${sub}" removed.`,
    addedSub: (sub: string) => `"${sub}" added.`,
    renamed: (label: string) => `Renamed to "${label}".`,
    savedCategory: (label: string) => `${label} saved.`,
    addedCategory: (label: string) => `${label} added.`,
    removedCategory: 'Category removed.',
    moved: (rules: number, transactions: number, from: string, to: string | null) =>
      `${plural(rules, 'rule')} and ${plural(transactions, 'transaction')} moved from "${from}" to ${to === null ? 'no sub-category' : `"${to}"`}.`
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
