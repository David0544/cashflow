// Pure rules for the Home tab: the date range, totals, spending by category and account
// labels. No Firebase or React imports; tested in Node.
import { CATEGORY_INFO, type CategoryDef } from '../../../functions/src/categorization/api.js';
import type { TransactionCategory } from '../../../shared/src/categories.js';
import type { FirestoreAccountDoc, FirestoreTransactionDoc } from '../../../shared/src/firestore-schema.js';

export type HomeTransaction = FirestoreTransactionDoc & { id: string };
export type HomeAccount = FirestoreAccountDoc;

/** Amounts per currency code. Transactions are never converted: a card may bill in USD. */
export type Money = Record<string, number>;

/** Inclusive calendar days as the date inputs give them ("2026-12-01"). */
export interface DateRange {
  from: string;
  to: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Show an account as stale when its last successful scrape is older than this. */
export const STALE_ACCOUNT_DAYS = 5;

/** A local calendar day as YYYY-MM-DD, as date inputs take it. */
export function toDayString(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function parseDay(day: string): Date {
  const [year, month, date] = day.split('-').map(Number);
  return new Date(year, month - 1, date);
}

/** The calendar month containing `now` with `offset` months added (-1: the month before). */
export function monthRange(now: Date, offset = 0): DateRange {
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const last = new Date(now.getFullYear(), now.getMonth() + offset + 1, 0);
  return { from: toDayString(first), to: toDayString(last) };
}

/** The `count` whole months before the month containing `now`, without it (2: October and November on 25 December). */
export function previousMonthsRange(now: Date, count: number): DateRange {
  return { from: monthRange(now, -count).from, to: monthRange(now, -1).to };
}

/** The month shortcuts offered over a date filter, in their order on screen. */
export const MONTH_SHORTCUTS = ['thisMonth', 'lastMonth', 'previousTwoMonths'] as const;
export type MonthShortcut = (typeof MONTH_SHORTCUTS)[number];

export function monthShortcutRange(shortcut: MonthShortcut, now: Date): DateRange {
  switch (shortcut) {
    case 'thisMonth':
      return monthRange(now);
    case 'lastMonth':
      return monthRange(now, -1);
    case 'previousTwoMonths':
      return previousMonthsRange(now, 2);
  }
}

/** The shortcut whose dates are exactly `range`, to show it as chosen; none for other dates. */
export function activeMonthShortcut(range: DateRange, now: Date): MonthShortcut | undefined {
  return MONTH_SHORTCUTS.find((shortcut) => {
    const dates = monthShortcutRange(shortcut, now);
    return dates.from === range.from && dates.to === range.to;
  });
}

/** Choices offered for "Last … days"; any other count can be typed. */
export const DAY_PRESETS = [30, 60, 90] as const;

/** Most days "Last … days" takes: ten years. */
export const MAX_DAYS_BACK = 3650;

/** A typed day count: a whole number from 1 to MAX_DAYS_BACK, else undefined. */
export function parseDaysBack(value: string): number | undefined {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) {
    return undefined;
  }
  const days = Number(trimmed);
  return days >= 1 && days <= MAX_DAYS_BACK ? days : undefined;
}

/** From `days` calendar days before `now` through the day of `now`, both included. */
export function lastDaysRange(now: Date, days: number): DateRange {
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - days);
  return { from: toDayString(from), to: toDayString(now) };
}

/**
 * Query bounds for a range: from local midnight of `from` up to (excluding) local midnight
 * after `to`. Sources store a purchase's local midnight as UTC (Israel: 22:00 or 21:00 the
 * day before), so comparing ISO strings against UTC day starts would shift days.
 */
export function rangeBounds(range: DateRange): { startIso: string; endIso: string } {
  const end = parseDay(range.to);
  end.setDate(end.getDate() + 1);
  return { startIso: parseDay(range.from).toISOString(), endIso: end.toISOString() };
}

/** Whether the inputs form a usable range (both set, not reversed). */
export function isValidRange(range: DateRange): boolean {
  const pattern = /^\d{4}-\d{2}-\d{2}$/;
  return pattern.test(range.from) && pattern.test(range.to) && range.from <= range.to;
}

function add(money: Money, currency: string, amount: number): void {
  money[currency] = (money[currency] ?? 0) + amount;
}

export interface Totals {
  /** Money out as positive amounts. */
  out: Money;
  in: Money;
  net: Money;
  pendingCount: number;
}

/** Ids of the categories whose transactions Home leaves out of its totals (ADR-020). */
export function excludedCategoryIds(categories: readonly CategoryDef[]): ReadonlySet<string> {
  return new Set(categories.filter((category) => category.excludeFromTotals).map((category) => category.id));
}

const isExcluded = (tx: HomeTransaction, excluded: ReadonlySet<string>) => !!tx.classification?.category && excluded.has(tx.classification.category);

/** Money in and out over the range. Neutral (zero) rows count for neither, nor do rows of an excluded category. */
export function totals(transactions: readonly HomeTransaction[], excluded: ReadonlySet<string> = new Set()): Totals {
  const result: Totals = { out: {}, in: {}, net: {}, pendingCount: 0 };
  for (const tx of transactions) {
    if (isExcluded(tx, excluded)) {
      continue;
    }
    if (tx.direction === 'debit') {
      add(result.out, tx.chargedCurrency, -tx.signedAmount);
    } else if (tx.direction === 'credit') {
      add(result.in, tx.chargedCurrency, tx.signedAmount);
    }
    if (tx.direction !== 'neutral') {
      add(result.net, tx.chargedCurrency, tx.signedAmount);
    }
    if (tx.status === 'pending') {
      result.pendingCount += 1;
    }
  }
  return result;
}

export const UNCATEGORIZED = 'uncategorized';
export type CategoryKey = TransactionCategory | typeof UNCATEGORIZED;

/**
 * A category's label from the list (ADR-016); the built-in label, or the id, when the list
 * lacks it. `uncategorized` is the text for none, in the screen's language.
 */
export function categoryLabel(key: CategoryKey, categories: readonly CategoryDef[], uncategorized = 'Not categorized yet'): string {
  if (key === UNCATEGORIZED) {
    return uncategorized;
  }
  return categories.find((category) => category.id === key)?.label ?? (CATEGORY_INFO as Partial<Record<string, { label: string }>>)[key]?.label ?? key;
}

export interface CategoryRow {
  category: CategoryKey;
  amount: Money;
  count: number;
  /** Share of all ILS money out, 0–1; 0 when there is none. */
  share: number;
}

/**
 * Money out per category (the shown one), largest ILS amount first.
 * Rows without a category form their own row, so the rows always add up to Money out.
 */
export function spendingByCategory(transactions: readonly HomeTransaction[], excluded: ReadonlySet<string> = new Set()): CategoryRow[] {
  const rows = new Map<CategoryKey, CategoryRow>();
  for (const tx of transactions) {
    if (tx.direction !== 'debit' || isExcluded(tx, excluded)) {
      continue;
    }
    const key: CategoryKey = tx.classification?.category ?? UNCATEGORIZED;
    const row = rows.get(key) ?? { category: key, amount: {}, count: 0, share: 0 };
    add(row.amount, tx.chargedCurrency, -tx.signedAmount);
    row.count += 1;
    rows.set(key, row);
  }
  const totalIls = [...rows.values()].reduce((sum, row) => sum + (row.amount.ILS ?? 0), 0);
  return [...rows.values()]
    .map((row) => ({ ...row, share: totalIls > 0 ? (row.amount.ILS ?? 0) / totalIls : 0 }))
    .sort((a, b) => (b.amount.ILS ?? 0) - (a.amount.ILS ?? 0) || b.count - a.count);
}

/**
 * Income (credit) and outgoing (debit) rows, newest first; rows of an excluded category go
 * to `leftOut` instead, both directions together, so they stay in sight.
 */
export function splitByDirection(
  transactions: readonly HomeTransaction[],
  excluded: ReadonlySet<string> = new Set()
): {
  income: HomeTransaction[];
  outgoing: HomeTransaction[];
  leftOut: HomeTransaction[];
} {
  const newestFirst = [...transactions].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  const counted = newestFirst.filter((tx) => !isExcluded(tx, excluded));
  return {
    income: counted.filter((tx) => tx.direction === 'credit'),
    outgoing: counted.filter((tx) => tx.direction === 'debit'),
    leftOut: newestFirst.filter((tx) => isExcluded(tx, excluded) && tx.direction !== 'neutral')
  };
}

/** "Isracard main ··1234": the display name if set, else the login id, plus the last digits. */
export function accountLabel(account: Pick<HomeAccount, 'configId' | 'accountNumber' | 'displayName'>): string {
  const name = account.displayName?.trim() || account.configId;
  const digits = account.accountNumber.replace(/\D/g, '').slice(-4);
  return digits ? `${name} ··${digits}` : name;
}

/** Labels for transactions' `accountId` (an account doc id); unknown ids show as they are. */
export function accountLabels(accounts: readonly HomeAccount[]): (accountId: string) => string {
  const byId = new Map(accounts.map((account) => [account.id, accountLabel(account)]));
  return (accountId) => byId.get(accountId) ?? accountId;
}

/** Local midnight starting the day of `now`: charges from it on are still to come. */
export function startOfDayIso(now: Date): string {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString();
}

export interface AccountCharges {
  /** The earliest upcoming charge date and what will be charged then; null when none is known. */
  next: { dateIso: string; amount: Money; count: number } | null;
  /** Purchases the card company has not recorded yet; their charge date is not known. */
  pending: Money;
}

/**
 * Per account (doc id): the next charge and the pending total, as money out (positive;
 * refunds lower it). `upcoming` holds transactions charged from today on; only completed
 * ones count there, since a pending one's date is a guess (Visa Cal gives the purchase
 * date) and it is counted in `pending` instead. Charges are grouped by calendar day, so
 * sources that store different times on one billing date still add up.
 */
export function chargesByAccount(
  upcoming: readonly HomeTransaction[],
  pending: readonly HomeTransaction[]
): Map<string, AccountCharges> {
  const result = new Map<string, AccountCharges>();
  const entry = (accountId: string) => {
    const existing = result.get(accountId);
    if (existing) {
      return existing;
    }
    const created: AccountCharges = { next: null, pending: {} };
    result.set(accountId, created);
    return created;
  };

  const byAccount = new Map<string, HomeTransaction[]>();
  for (const tx of upcoming) {
    if (tx.status === 'completed' && tx.processedDate && tx.direction !== 'neutral') {
      byAccount.set(tx.accountId, [...(byAccount.get(tx.accountId) ?? []), tx]);
    }
  }
  for (const [accountId, rows] of byAccount) {
    const dayOf = (tx: HomeTransaction) => toDayString(new Date(tx.processedDate!));
    const first = rows.reduce((earliest, tx) => (tx.processedDate! < earliest.processedDate! ? tx : earliest));
    const nextDay = dayOf(first);
    const next = { dateIso: first.processedDate!, amount: {} as Money, count: 0 };
    for (const tx of rows.filter((row) => dayOf(row) === nextDay)) {
      add(next.amount, tx.chargedCurrency, -tx.signedAmount);
      next.count += 1;
    }
    entry(accountId).next = next;
  }

  for (const tx of pending) {
    if (tx.status === 'pending' && tx.direction !== 'neutral') {
      add(entry(tx.accountId).pending, tx.chargedCurrency, -tx.signedAmount);
    }
  }
  return result;
}

export function isStale(lastUpdatedIso: string, now: Date): boolean {
  return now.getTime() - new Date(lastUpdatedIso).getTime() > STALE_ACCOUNT_DAYS * DAY_MS;
}

/** Accounts sorted by label, for a stable list. */
export function sortAccounts(accounts: readonly HomeAccount[]): HomeAccount[] {
  return [...accounts].sort((a, b) => accountLabel(a).localeCompare(accountLabel(b)));
}

/** Whether an amount is money out or in, to color it; none for zero. */
export function amountTone(amount: number): 'out' | 'in' | undefined {
  return amount < 0 ? 'out' : amount > 0 ? 'in' : undefined;
}

/** Each currency's amount, ILS first, then the others by code: for a screen that styles each one. */
export function moneyParts(money: Money): { currency: string; amount: number }[] {
  return Object.keys(money)
    .sort((a, b) => (a === 'ILS' ? -1 : b === 'ILS' ? 1 : a.localeCompare(b)))
    .map((currency) => ({ currency, amount: money[currency] }));
}

/** "₪1,234.50"; ILS first, then other currencies joined with " + "; "—" when empty. */
export function formatMoney(money: Money): string {
  const parts = moneyParts(money);
  if (parts.length === 0) {
    return '—';
  }
  return parts.map(({ currency, amount }) => formatAmount(amount, currency)).join(' + ');
}

export function formatAmount(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency }).format(amount);
  } catch {
    // An unknown code from a source; show it rather than fail the whole screen.
    return `${amount.toFixed(2)} ${currency}`;
  }
}

/** Calendar day of a transaction, e.g. "03/12/2026". */
export function formatDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB');
}
