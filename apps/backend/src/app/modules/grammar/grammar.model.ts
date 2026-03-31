import mongoose, { Schema } from "mongoose";
import { IGrammarDocument } from "./grammar.interface.js";

const GrammarExampleSchema = new Schema({
  textZh: { type: String, required: true },
  textEn: { type: String, required: true },
  textPinyin: { type: String, required: true },
  textAudio: { type: String },
  order: { type: Number, required: true },
});

const GrammarSchema = new Schema<IGrammarDocument>(
  {
    course: { type: Schema.Types.ObjectId, ref: "Course", required: true },
    lesson: { type: Schema.Types.ObjectId, ref: "Lesson", required: true },
    reading: { type: Schema.Types.ObjectId, ref: "Reading" },
    title: { type: String, required: true },
    order: { type: Number, required: true },
    explanation: { type: String, required: true },
    structure: { type: String, required: true },
    examples: [GrammarExampleSchema],
  },
  { timestamps: true },
);

GrammarSchema.index({ lesson: 1, order: 1 });
GrammarSchema.index({ course: 1, lesson: 1, order: 1 });
GrammarSchema.index({ lesson: 1, reading: 1, order: 1 });

export const GrammarModel = mongoose.model<IGrammarDocument>(
  "Grammar",
  GrammarSchema,
);
