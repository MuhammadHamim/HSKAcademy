import { Document, Types } from "mongoose";
import { FEEDBACK_CATEGORIES, FEEDBACK_STATUSES } from "./feedback.constant.js";

export type FeedbackCategory = (typeof FEEDBACK_CATEGORIES)[number];
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

export interface IFeedback {
  user: Types.ObjectId;
  userName: string;
  userEmail: string;
  category: FeedbackCategory;
  message: string;
  sourcePath?: string;
  status: FeedbackStatus;
  adminNote?: string;
}

export interface IFeedbackDocument extends Document, IFeedback {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateFeedbackInput {
  category: FeedbackCategory;
  message: string;
  sourcePath?: string;
}

export interface IUpdateFeedbackStatusInput {
  status: FeedbackStatus;
  adminNote?: string;
}
