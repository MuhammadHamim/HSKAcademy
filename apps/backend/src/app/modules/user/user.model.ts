import mongoose, { Schema } from "mongoose";
import { IUserDocument } from "./user.interface.js";
import { USER_ROLE, USER_STATUSES } from "./user.constant.js";

const UserSchema = new Schema<IUserDocument>(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    name: { type: String, required: true, trim: true },
    role: {
      type: String,
      enum: [USER_ROLE],
      default: USER_ROLE,
      immutable: true,
      required: true,
    },
    status: {
      type: String,
      enum: USER_STATUSES,
      default: "active",
      required: true,
    },
    themePreference: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "system",
      required: true,
    },
    passwordHash: { type: String, required: true, select: false },
    tokenVersion: { type: Number, default: 0, required: true },
    lastLoginAt: { type: Date },
    passwordResetTokenHash: { type: String, select: false },
    passwordResetTokenExpiresAt: { type: Date, select: false },
  },
  { timestamps: true },
);

UserSchema.index({ status: 1, createdAt: -1 });
UserSchema.index({ passwordResetTokenHash: 1, passwordResetTokenExpiresAt: 1 });

export const UserModel = mongoose.model<IUserDocument>("User", UserSchema);
