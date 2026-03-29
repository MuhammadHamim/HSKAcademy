import { Document } from "mongoose";
import { USER_ROLE, USER_STATUSES } from "./user.constant.js";

export type UserRole = typeof USER_ROLE;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface IUser {
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
  passwordHash: string;
  tokenVersion: number;
  lastLoginAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetTokenExpiresAt?: Date;
}

export interface IUserDocument extends Document, IUser {
  createdAt: Date;
  updatedAt: Date;
}

export interface IUserSafe {
  _id: string;
  email: string;
  name: string;
  role: UserRole;
  status: UserStatus;
}

export interface ICreateLearnerInput {
  email: string;
  name: string;
  password: string;
}

export type IUpdateLearnerInput = Partial<
  Omit<ICreateLearnerInput, "password">
> & {
  status?: UserStatus;
  password?: string;
};
