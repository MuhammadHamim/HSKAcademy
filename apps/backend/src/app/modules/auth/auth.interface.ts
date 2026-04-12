import { IAdminSafe } from "@/app/modules/admin/admin.interface.js";
import { IUserSafe } from "@/app/modules/user/user.interface.js";
import { AUTH_ROLES } from "./auth.constant.js";

export type TAuthRole = (typeof AUTH_ROLES)[number];

export type IAuthSafeAccount = IAdminSafe | IUserSafe;

export interface ILoginInput {
  email: string;
  password: string;
  role?: TAuthRole;
}

export interface ILoginResult {
  accessToken: string;
  refreshToken: string;
  user: IAuthSafeAccount;
}

export interface IRefreshResult {
  accessToken: string;
  refreshToken: string;
  role: TAuthRole;
}

export interface IRegisterLearnerInput {
  email: string;
  name: string;
  password: string;
}

export interface IForgotPasswordInput {
  email: string;
}

export interface IForgotPasswordResult {
  issued: boolean;
  resetToken?: string;
}

export interface IResetPasswordInput {
  token: string;
  password: string;
}

export interface IJwtAuthPayload {
  _id: string;
  email: string;
  role: TAuthRole;
  tokenVersion: number;
  jti?: string;
  exp?: number;
  iat?: number;
}
