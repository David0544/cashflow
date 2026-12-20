import { useCallback, useEffect, useState } from 'react';
import type { Role, UserSummary } from '../../../functions/src/users/api.js';
import * as service from './users-service.js';
import { describeCallError } from './users-view.js';

/**
 * User list and actions for the Admin tab. Every action reloads the list afterwards, so
 * the table always shows what Firebase Auth holds. Actions resolve to true on success.
 */
export function useUsers() {
  const [users, setUsers] = useState<UserSummary[]>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  // Runs one action (or none, to just load), then reloads the list. While it runs, `busy`
  // disables the buttons so two changes cannot overlap.
  const run = useCallback(async (action?: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(undefined);
    try {
      await action?.();
      setUsers(await service.fetchUsers());
      return true;
    } catch (caught) {
      setError(describeCallError(caught));
      return false;
    } finally {
      setBusy(false);
    }
  }, []);

  // Load the list once when the Admin tab opens.
  useEffect(() => {
    void run();
  }, [run]);

  return {
    users,
    error,
    busy,
    add: (email: string, role: Role) => run(() => service.addUser({ email, role })),
    setRole: (uid: string, role: Role) => run(() => service.setUserRole({ uid, role })),
    setDisabled: (uid: string, disabled: boolean) => run(() => service.setUserDisabled({ uid, disabled })),
    remove: (uid: string) => run(() => service.deleteUser({ uid }))
  };
}
