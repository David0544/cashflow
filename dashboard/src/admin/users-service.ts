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

async function call<Req, Res>(name: string, data: Req): Promise<Res> {
  const result = await httpsCallable<Req, Res>(functions, name)(data);
  return result.data;
}

export const fetchUsers = () => call<undefined, UserSummary[]>(USER_FUNCTIONS.list, undefined);
export const addUser = (request: AddUserRequest) => call<AddUserRequest, UserSummary>(USER_FUNCTIONS.add, request);
export const setUserRole = (request: SetUserRoleRequest) =>
  call<SetUserRoleRequest, UserSummary>(USER_FUNCTIONS.setRole, request);
export const setUserDisabled = (request: SetUserDisabledRequest) =>
  call<SetUserDisabledRequest, UserSummary>(USER_FUNCTIONS.setDisabled, request);
export const deleteUser = (request: DeleteUserRequest) => call<DeleteUserRequest, void>(USER_FUNCTIONS.remove, request);
