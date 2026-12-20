// The only module that calls the user management functions; UI code goes through it.
import { httpsCallable } from 'firebase/functions';
import {
  USER_FUNCTIONS,
  type AddUserRequest,
  type DeleteUserRequest,
  type SetUserDisabledRequest,
  type SetUserRoleRequest,
  type UserSummary
} from '../../../functions/src/users/api.js';
import { functions } from '../firebase/app.js';

/** Calls one callable function by name and returns its result. Errors are thrown as-is. */
async function call<Req, Res>(name: string, data: Req): Promise<Res> {
  const result = await httpsCallable<Req, Res>(functions, name)(data);
  return result.data;
}

/** Every account with its role and status, sorted by email. */
export const fetchUsers = () => call<undefined, UserSummary[]>(USER_FUNCTIONS.list, undefined);
/** Creates an account for an email with a role; the person is "invited" until their first sign-in. */
export const addUser = (request: AddUserRequest) => call<AddUserRequest, UserSummary>(USER_FUNCTIONS.add, request);
/** Changes another user's role (`admin` or `viewer`). */
export const setUserRole = (request: SetUserRoleRequest) =>
  call<SetUserRoleRequest, UserSummary>(USER_FUNCTIONS.setRole, request);
/** Disables (blocks sign-in) or re-enables another user's account. */
export const setUserDisabled = (request: SetUserDisabledRequest) =>
  call<SetUserDisabledRequest, UserSummary>(USER_FUNCTIONS.setDisabled, request);
/** Deletes another user's account. */
export const deleteUser = (request: DeleteUserRequest) => call<DeleteUserRequest, void>(USER_FUNCTIONS.remove, request);
