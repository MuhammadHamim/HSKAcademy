import mongoose, { Schema } from "mongoose";
import type {
  ActivityContext,
  IActivityUserDocument,
} from "./activity.interface.js";

const ActivityContextSchema = new Schema<ActivityContext>(
  {
    deviceCategory: {
      type: String,
      enum: ["mobile", "tablet", "desktop", "unknown"],
    },
    clientType: { type: String, enum: ["app", "browser"] },
    routePath: { type: String, trim: true, maxlength: 240 },
    courseId: { type: String, trim: true, maxlength: 120 },
    courseSlug: { type: String, trim: true, maxlength: 160 },
    lessonId: { type: String, trim: true, maxlength: 120 },
    lessonOrder: { type: Number, min: 1 },
    lessonTitle: { type: String, trim: true, maxlength: 240 },
    section: { type: String, trim: true, maxlength: 40 },
    sectionLabel: { type: String, trim: true, maxlength: 120 },
  },
  { _id: false },
);

const ActivityUserSchema = new Schema<IActivityUserDocument>(
  {
    userId: { type: String, required: true, unique: true, index: true },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, required: true, trim: true, lowercase: true },
    totalSeconds: { type: Number, required: true, min: 0, default: 0 },
    sessionCount: { type: Number, required: true, min: 0, default: 0 },
    isActive: { type: Boolean, required: true, default: true },
    lastActivityAt: { type: Date, required: true, index: true },
    currentContext: { type: ActivityContextSchema },
  },
  { timestamps: true },
);

export const ActivityUserModel = mongoose.model<IActivityUserDocument>(
  "ActivityUser",
  ActivityUserSchema,
);
