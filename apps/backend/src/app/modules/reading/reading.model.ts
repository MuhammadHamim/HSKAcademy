import mongoose, { Schema } from "mongoose";
import { IReadingDocument } from "./reading.interface.js";

const ContentBlockSchema = new Schema({
  narrator: { type: String },
  textZh: { type: String, required: true },
  textEn: { type: String, default: "" },
  textPinyin: { type: String, default: "" },
  textAudio: { type: String },
  order: { type: Number, required: true },
});

const ListeningAudioMetaSchema = new Schema(
  {
    sourceFileName: { type: String, trim: true },
    source: { type: String, trim: true },
    purpose: { type: String, trim: true },
    uploadScopeKey: { type: String, trim: true },
    courseId: { type: String, trim: true },
    lessonOrder: { type: Number },
    readingOrder: { type: Number },
    cloudinaryPublicId: { type: String, trim: true },
    assignedAt: { type: Date },
  },
  { _id: false },
);

const ReadingSchema = new Schema<IReadingDocument>(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    titleZh: { type: String, required: true },
    titleEn: { type: String, default: "" },
    titlePinyin: { type: String, default: "" },
    listeningUrl: { type: String },
    listeningAudioMeta: { type: ListeningAudioMetaSchema },
    order: { type: Number, required: true },
    content: [ContentBlockSchema],
  },
  { timestamps: true },
);

ReadingSchema.index({ lesson: 1, order: 1 });
ReadingSchema.index({ course: 1, lesson: 1, order: 1 });

export const ReadingModel = mongoose.model<IReadingDocument>(
  "Reading",
  ReadingSchema,
);
