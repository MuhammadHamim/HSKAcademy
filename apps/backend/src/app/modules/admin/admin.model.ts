import mongoose, { Schema } from "mongoose";
import {
  ADMIN_CREATED_BY_SOURCES,
  ADMIN_ROLE,
  ADMIN_STATUSES,
} from "./admin.constant.js";
import { IAdminDocument } from "./admin.interface.js";

const AdminSchema = new Schema<IAdminDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: [ADMIN_ROLE],
      default: ADMIN_ROLE,
      immutable: true,
      required: true,
    },
    status: {
      type: String,
      enum: ADMIN_STATUSES,
      default: "active",
      required: true,
    },
    passwordHash: { type: String, required: true, select: false },
    tokenVersion: { type: Number, default: 0, required: true },
    lastLoginAt: { type: Date },
    createdBy: {
      source: { type: String, enum: ADMIN_CREATED_BY_SOURCES },
      adminId: { type: String },
      name: { type: String },
      email: { type: String },
    },
  },
  { timestamps: true },
);

AdminSchema.index({ status: 1, createdAt: -1 });

export const AdminModel = mongoose.model<IAdminDocument>("Admin", AdminSchema);
