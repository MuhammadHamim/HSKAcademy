import mongoose, { Schema } from "mongoose";
import {
  FEEDBACK_CATEGORIES,
  FEEDBACK_STATUSES,
} from "./feedback.constant.js";
import { IFeedbackDocument } from "./feedback.interface.js";

const FeedbackSchema = new Schema<IFeedbackDocument>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    userEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      index: true,
    },
    category: {
      type: String,
      enum: FEEDBACK_CATEGORIES,
      required: true,
      index: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    sourcePath: {
      type: String,
      trim: true,
      maxlength: 180,
      index: true,
    },
    status: {
      type: String,
      enum: FEEDBACK_STATUSES,
      required: true,
      default: "new",
      index: true,
    },
    adminNote: {
      type: String,
      trim: true,
      maxlength: 1200,
    },
  },
  { timestamps: true },
);

FeedbackSchema.index({ createdAt: -1 });
FeedbackSchema.index({ category: 1, status: 1, createdAt: -1 });

export const FeedbackModel = mongoose.model<IFeedbackDocument>(
  "Feedback",
  FeedbackSchema,
);
