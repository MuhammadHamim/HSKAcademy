import { Document, Types } from "mongoose";

export interface IVocabulary {
  course: Types.ObjectId;
  lesson: Types.ObjectId;
  reading?: Types.ObjectId;
  titleZh: string;
  pinyin: string;
  titleEn: string;
  partsOfSpeech: string;
  audioUrl?: string;
  order: number;
}

export interface IVocabularyDocument extends Document, IVocabulary {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateVocabularyInput extends Omit<
  IVocabulary,
  "course" | "lesson" | "reading"
> {
  course: string;
  lesson: string;
  reading?: string;
}

export type IUpdateVocabularyInput = Partial<ICreateVocabularyInput>;
