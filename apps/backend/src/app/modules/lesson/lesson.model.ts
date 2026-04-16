import mongoose, { Schema } from "mongoose";
import { ILessonDocument } from "./lesson.interface.js";

const LessonSchema = new Schema<ILessonDocument>(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    slug: { type: String, required: true, trim: true },
    type: { type: String, enum: ["standard", "workbook"], default: "standard" },
    titleZh: { type: String, required: true },
    titleEn: { type: String, required: true },
    titlePinyin: { type: String, required: true },
    listeningAudioUrl: { type: String, trim: true },
    listeningAudioUrls: [{ type: String, trim: true }],
    order: { type: Number, required: true },
    isPublished: { type: Boolean, default: false },
  },
  { timestamps: true },
);

LessonSchema.index({ course: 1, order: 1 });
LessonSchema.index({ course: 1, isPublished: 1, order: 1 });
LessonSchema.index({ course: 1, slug: 1 }, { unique: true });

export const LessonModel = mongoose.model<ILessonDocument>(
  "Lesson",
  LessonSchema,
);
