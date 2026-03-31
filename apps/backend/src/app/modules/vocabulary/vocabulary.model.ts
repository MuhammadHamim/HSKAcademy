import mongoose, { Schema } from "mongoose";
import { IVocabularyDocument } from "./vocabulary.interface.js";

const VocabularySchema = new Schema<IVocabularyDocument>(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    reading: { type: Schema.Types.ObjectId, ref: "Reading" },
    titleZh: { type: String, required: true },
    pinyin: { type: String, required: true },
    titleEn: { type: String, required: true },
    partsOfSpeech: { type: String, required: true },
    audioUrl: { type: String },
    order: { type: Number, required: true },
  },
  { timestamps: true },
);

VocabularySchema.index({ lesson: 1, order: 1 });
VocabularySchema.index({ course: 1, lesson: 1 });
VocabularySchema.index({ course: 1, lesson: 1, order: 1 });
VocabularySchema.index({ lesson: 1, reading: 1, order: 1 });

export const VocabularyModel = mongoose.model<IVocabularyDocument>(
  "Vocabulary",
  VocabularySchema,
);
