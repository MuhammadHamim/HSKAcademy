import mongoose, { Schema } from "mongoose";
import { ICourseDocument } from "./course.interface.js";

const CourseSchema = new Schema<ICourseDocument>(
  {
    name: { type: String, required: true, trim: true },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    level: { type: Number, required: true, min: 1, max: 9 },
    titleZh: { type: String, required: true },
    titleEn: { type: String, required: true },
    titlePinyin: { type: String, required: true },
    description: { type: String, default: "" },
    isPublished: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
  },
  { timestamps: true },
);

CourseSchema.index({ level: 1 });
CourseSchema.index({ order: 1 });
CourseSchema.index({ isPublished: 1, order: 1 });
CourseSchema.index({ isPublished: 1, level: 1, order: 1, _id: 1 });
CourseSchema.index({ order: 1, _id: 1 });

export const CourseModel = mongoose.model<ICourseDocument>(
  "Course",
  CourseSchema,
);
