import mongoose, { Schema } from "mongoose";
import { IStoryDocument } from "./story.interface.js";

const StorySchema = new Schema<IStoryDocument>(
  {
    slug: { type: String, required: true, unique: true, trim: true },
    titleZh: { type: String, required: true, trim: true },
    titleEn: { type: String, required: true, trim: true },
    titlePinyin: { type: String, default: "", trim: true },
    hskLevel: {
      type: Number,
      required: true,
      enum: [1, 2, 3, 4, 5, 6, 7, 8, 9],
    },
    genre: {
      type: String,
      required: true,
      enum: [
        "slice-of-life",
        "mystery",
        "romance",
        "sci-fi",
        "historical",
        "wuxia",
        "adventure",
        "horror",
        "comedy",
        "other",
      ],
    },
    coverImageUrl: { type: String },
    coverImagePublicId: { type: String },
    description: { type: String, required: true },
    descriptionZh: { type: String },
    totalChapters: { type: Number, default: 0 },
    publishStatus: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
    tags: { type: [String], default: [] },
    isFeatured: { type: Boolean, default: false },
    difficultyNote: { type: String },
    readingTimeMinutes: { type: Number },
  },
  { timestamps: true },
);

StorySchema.index({ slug: 1 }, { unique: true });
StorySchema.index({ hskLevel: 1, publishStatus: 1 });
StorySchema.index({ isFeatured: 1, publishStatus: 1 });

export const StoryModel = mongoose.model<IStoryDocument>("Story", StorySchema);
