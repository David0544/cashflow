// The only module that reads transactions and accounts: live Firestore queries, allowed to
// admins and viewers by firestore.rules. UI code goes through it.
import { collection, onSnapshot, orderBy, query, where, type Unsubscribe } from 'firebase/firestore';
import { firestore } from '../firebase/app.js';
import type { HomeAccount, HomeTransaction } from './home-view.js';

/**
 * Calls `onChange` with every transaction dated in [startIso, endIso) now and on every
 * change (a scrape or categorization lands without a refresh). A range filter and order on
 * the same field need no composite index.
 */
export function watchTransactions(
  startIso: string,
  endIso: string,
  onChange: (transactions: HomeTransaction[]) => void,
  onError: (error: Error) => void
): Unsubscribe {
  const inRange = query(
    collection(firestore, 'transactions'),
    where('date', '>=', startIso),
    where('date', '<', endIso),
    orderBy('date', 'desc')
  );
  return onSnapshot(
    inRange,
    (snapshot) => onChange(snapshot.docs.map((doc) => ({ ...(doc.data() as Omit<HomeTransaction, 'id'>), id: doc.id }))),
    onError
  );
}

/** Calls `onChange` with every account and card now and after each scrape. */
export function watchAccounts(onChange: (accounts: HomeAccount[]) => void, onError: (error: Error) => void): Unsubscribe {
  return onSnapshot(
    collection(firestore, 'accounts'),
    (snapshot) => onChange(snapshot.docs.map((doc) => ({ ...(doc.data() as HomeAccount), id: doc.id }))),
    onError
  );
}
