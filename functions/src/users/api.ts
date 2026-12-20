// Contract of the admin-only user management functions, shared with the dashboard
// (dashboard/src/admin imports it), so request and response shapes cannot drift apart.
// Kept free of imports so either side can compile it.

/** Dashboard roles, stored as each account's `role` custom claim (ADR-008). */
export const ROLES = ['admin', 'viewer'] as const;
export type Role = (typeof ROLES)[number];

/** `invited`: created by an admin, never signed in. `disabled`: suspended with Auth's Disable. */
export type UserStatus = 'invited' | 'active' | 'disabled';

export interface UserSummary {
  uid: string;
  email: string;
  displayName: string | null;
  /** null when the account has no known role; it can sign in but sees nothing. */
  role: Role | null;
  status: UserStatus;
  createdAtIso: string;
  lastSignInAtIso: string | null;
}

export interface AddUserRequest {
  email: string;
  role: Role;
}

export interface SetUserRoleRequest {
  uid: string;
  role: Role;
}

export interface SetUserDisabledRequest {
  uid: string;
  disabled: boolean;
}

export interface DeleteUserRequest {
  uid: string;
}

/** Names of the deployed callable functions, as the dashboard calls them. */
export const USER_FUNCTIONS = {
  list: 'listUsers',
  add: 'addUser',
  setRole: 'setUserRole',
  setDisabled: 'setUserDisabled',
  remove: 'deleteUser'
} as const;
