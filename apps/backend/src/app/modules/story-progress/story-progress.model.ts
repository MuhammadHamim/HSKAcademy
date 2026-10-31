import mongoose, { Schema } from "mongoose";
import { IStoryProgressDocument } from "./story-progress.interface.js";

const StoryProgressSchema = new Schema<IStoryProgressDocument>(
  {
    userId: { type: String, required: true, trim: true },
    story: { type: Schema.Types.ObjectId, ref: "Story", required: true },
    lastChapterNumber: { type: Number, default: 1 },
    completedChapterNumbers: { type: [Number], default: [] },
    scrollProgressByChapter: {
      type: Map,
      of: Number,
      default: {},
    },
    lastReadAt: { type: Date, default: Date.now },
    totalReadingTimeMs: { type: Number, default: 0 },
  },
  { timestamps: true },
);

StoryProgressSchema.index({ userId: 1, story: 1 }, { unique: true });
StoryProgressSchema.index({ userId: 1, lastReadAt: -1 });

export const StoryProgressModel = mongoose.model<IStoryProgressDocument>(
  "StoryProgress",
  StoryProgressSchema,
);
