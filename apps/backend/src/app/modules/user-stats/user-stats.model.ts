import mongoose, { Schema, type Document, type Types } from "mongoose";

export interface IUserStatsDocument extends Document {
  user: Types.ObjectId;
  xp: number;
  wordsLearned: number;
  level: number;
  quizzesDone: number;
  streak: {
    current: number;
    longest: number;
    lastActiveDate?: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

const UserStatsSchema = new Schema<IUserStatsDocument>(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    xp: { type: Number, default: 0, min: 0 },
    wordsLearned: { type: Number, default: 0, min: 0 },
    level: { type: Number, default: 1, min: 1, max: 9 },
    quizzesDone: { type: Number, default: 0, min: 0 },
    streak: {
      current: { type: Number, default: 0, min: 0 },
      longest: { type: Number, default: 0, min: 0 },
      lastActiveDate: { type: String },
    },
  },
  { timestamps: true },
);

UserStatsSchema.index({ updatedAt: -1 });

export const UserStatsModel = mongoose.model<IUserStatsDocument>(
  "UserStats",
  UserStatsSchema,
);
