import mongoose, { Schema } from "mongoose";
import type {
  ActivityContext,
  ActivitySegment,
  IActivitySessionDocument,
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
    section: {
      type: String,
      enum: [
        "vocabulary",
        "reading",
        "grammar",
        "characters",
        "flashcards",
        "exercises",
        "other",
      ],
    },
    sectionLabel: { type: String, trim: true, maxlength: 120 },
  },
  { _id: false },
);

const ActivitySegmentSchema = new Schema<ActivitySegment>(
  {
    ...ActivityContextSchema.obj,
    startedAt: { type: Date, required: true },
    endedAt: { type: Date },
    durationSeconds: { type: Number, required: true, min: 0, default: 0 },
  },
  { _id: false },
);

const ActivitySessionSchema = new Schema<IActivitySessionDocument>(
  {
    sessionId: { type: String, required: true, trim: true },
    userId: { type: String, required: true, index: true },
    userName: { type: String, required: true, trim: true },
    userEmail: { type: String, required: true, trim: true, lowercase: true },
    startedAt: { type: Date, required: true, index: true },
    lastActivityAt: { type: Date, required: true, index: true },
    endedAt: { type: Date },
    durationSeconds: { type: Number, required: true, min: 0, default: 0 },
    currentContext: { type: ActivityContextSchema },
    segments: { type: [ActivitySegmentSchema], default: [] },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

ActivitySessionSchema.index({ userId: 1, lastActivityAt: -1 });
ActivitySessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
ActivitySessionSchema.index({ sessionId: 1, userId: 1 }, { unique: true });

export const ActivitySessionModel = mongoose.model<IActivitySessionDocument>(
  "ActivitySession",
  ActivitySessionSchema,
);
