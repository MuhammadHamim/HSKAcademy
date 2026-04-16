import { Document, Types } from "mongoose";

export type LessonType = "standard" | "workbook";

export interface ILesson {
  course: Types.ObjectId;
  slug: string;
  type: LessonType;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  listeningAudioUrl?: string;
  listeningAudioUrls?: string[];
  order: number;
  isPublished: boolean;
}

export interface ILessonDocument extends Document, ILesson {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateLessonInput extends Omit<ILesson, "course"> {
  course: string;
}

export type IUpdateLessonInput = Partial<ICreateLessonInput>;
