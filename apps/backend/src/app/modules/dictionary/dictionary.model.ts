import mongoose, { Schema } from "mongoose";
import { IDictionaryDocument } from "./dictionary.interface.js";

const DictionarySchema = new Schema<IDictionaryDocument>(
  {
    traditional: { type: String, required: true, trim: true },
    simplified: { type: String, required: true, trim: true },
    pinyinNumbered: { type: String, required: true, trim: true },
    pinyinToneAgnostic: { type: String, required: true, trim: true },
    englishDefinitions: {
      type: [String],
      required: true,
      default: [],
    },
    englishNormalized: {
      type: [String],
      required: true,
      default: [],
    },
    hskLevel: { type: Number, min: 1, max: 9, default: null },
    searchTokens: {
      exact: { type: [String], required: true, default: [] },
      toneAgnostic: { type: [String], required: true, default: [] },
      initials: { type: [String], required: true, default: [] },
      partial: { type: [String], required: true, default: [] },
      english: { type: [String], required: true, default: [] },
    },
  },
  { timestamps: true },
);

DictionarySchema.index(
  { traditional: 1, simplified: 1, pinyinNumbered: 1 },
  { unique: true },
);
DictionarySchema.index({ simplified: 1, hskLevel: 1 });
DictionarySchema.index({ traditional: 1, hskLevel: 1 });
DictionarySchema.index({ pinyinToneAgnostic: 1, hskLevel: 1 });
DictionarySchema.index({ "searchTokens.exact": 1, hskLevel: 1 });
DictionarySchema.index({ "searchTokens.toneAgnostic": 1, hskLevel: 1 });
DictionarySchema.index({ "searchTokens.initials": 1, hskLevel: 1 });
DictionarySchema.index({ "searchTokens.partial": 1, hskLevel: 1 });
DictionarySchema.index({ "searchTokens.english": 1, hskLevel: 1 });

export const DictionaryModel = mongoose.model<IDictionaryDocument>(
  "DictionaryEntry",
  DictionarySchema,
);
