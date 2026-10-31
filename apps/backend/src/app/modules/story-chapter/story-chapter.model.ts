import mongoose, { Schema } from "mongoose";
import { IStoryChapterDocument } from "./story-chapter.interface.js";

const StoryTokenSchema = new Schema(
  {
    index: { type: Number, required: true },
    hanzi: { type: String, required: true },
    pinyin: { type: String, default: "" },
    pinyinNumbered: { type: String, default: "" },
    tones: { type: [Number], default: [] },
    hskLevel: { type: Number, default: null },
    wordId: { type: String },
    isWord: { type: Boolean, default: false },
    isParagraphBreak: { type: Boolean },
  },
  { _id: false },
);

const WordTimingSchema = new Schema(
  {
    tokenIndex: { type: Number, required: true },
    startMs: { type: Number, required: true },
    endMs: { type: Number, required: true },
  },
  { _id: false },
);

const AudioMetaSchema = new Schema(
  {
    cloudinaryPublicId: { type: String, trim: true },
    source: { type: String, trim: true },
    purpose: { type: String, trim: true },
    uploadScopeKey: { type: String, trim: true },
    assignedAt: { type: Date },
  },
  { _id: false },
);

const StoryChapterSchema = new Schema<IStoryChapterDocument>(
  {
    story: { type: Schema.Types.ObjectId, ref: "Story", required: true },
    chapterNumber: { type: Number, required: true },
    titleZh: { type: String, required: true, trim: true },
    titleEn: { type: String, required: true, trim: true },
    titlePinyin: { type: String, default: "", trim: true },
    slug: { type: String, required: true, trim: true },
    rawText: { type: String, required: true },
    tokens: { type: [StoryTokenSchema], default: [] },
    tokensProcessedAt: { type: Date },
    audioUrl: { type: String },
    audioMeta: { type: AudioMetaSchema },
    audioDurationMs: { type: Number },
    wordTimings: { type: [WordTimingSchema], default: [] },
    timingSource: { type: String, enum: ["estimated", "aligned"] },
    publishStatus: {
      type: String,
      enum: ["draft", "published"],
      default: "draft",
    },
    readingTimeMinutes: { type: Number },
    wordCount: { type: Number },
  },
  { timestamps: true },
);

StoryChapterSchema.index({ story: 1, chapterNumber: 1 }, { unique: true });
StoryChapterSchema.index({ story: 1, publishStatus: 1, chapterNumber: 1 });

export const StoryChapterModel = mongoose.model<IStoryChapterDocument>(
  "StoryChapter",
  StoryChapterSchema,
);
