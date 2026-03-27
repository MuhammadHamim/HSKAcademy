import mongoose, { Document, Schema, Types } from "mongoose";

export interface ICultureDocument extends Document {
  lesson: Types.ObjectId;
  status: "placeholder" | "ready";
  sourceHash: string;
  title: string;
  body: string;
  relatedTopics: string[];
  generatedAt: Date;
}

const CultureSchema = new Schema<ICultureDocument>(
  {
    lesson: {
      type: Schema.Types.ObjectId,
      ref: "Lesson",
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: ["placeholder", "ready"],
      default: "placeholder",
      required: true,
    },
    sourceHash: { type: String, required: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    relatedTopics: { type: [String], default: [] },
    generatedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

CultureSchema.index({ generatedAt: -1 });

export const CultureModel = mongoose.model<ICultureDocument>(
  "Culture",
  CultureSchema,
);
