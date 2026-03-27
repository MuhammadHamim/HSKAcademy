import { Document } from "mongoose";
import {
  ADMIN_CREATED_BY_SOURCES,
  ADMIN_ROLE,
  ADMIN_STATUSES,
} from "./admin.constant.js";

export type AdminRole = typeof ADMIN_ROLE;
export type AdminStatus = (typeof ADMIN_STATUSES)[number];
export type AdminCreatedBySource = (typeof ADMIN_CREATED_BY_SOURCES)[number];

export interface IAdminCreatedBy {
  source: AdminCreatedBySource;
  adminId?: string;
  name?: string;
  email?: string;
}

export interface IAdmin {
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
  passwordHash: string;
  tokenVersion: number;
  lastLoginAt?: Date;
  createdBy?: IAdminCreatedBy;
}

export interface IAdminDocument extends Document, IAdmin {
  createdAt: Date;
  updatedAt: Date;
}

export interface IAdminSafe {
  _id: string;
  email: string;
  name: string;
  role: AdminRole;
  status: AdminStatus;
}

export interface ICreateAdminInput {
  email: string;
  name: string;
  password: string;
  createdBy?: IAdminCreatedBy;
}

export type IUpdateAdminInput = Partial<Omit<ICreateAdminInput, "password">> & {
  status?: AdminStatus;
  password?: string;
};
