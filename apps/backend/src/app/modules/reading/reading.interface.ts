import { Document, Types } from "mongoose";

export interface IReadingContentBlock {
  narrator?: string;
  textZh: string;
  textEn: string;
  textPinyin: string;
  textAudio?: string;
  order: number;
}

export interface IReadingListeningAudioMeta {
  sourceFileName?: string;
  source?: string;
  purpose?: string;
  uploadScopeKey?: string;
  courseId?: string;
  lessonOrder?: number;
  readingOrder?: number;
  cloudinaryPublicId?: string;
  assignedAt?: Date;
}

export interface IReading {
  course: Types.ObjectId;
  lesson: Types.ObjectId;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  listeningUrl?: string;
  listeningAudioMeta?: IReadingListeningAudioMeta;
  order: number;
  content: IReadingContentBlock[];
}

export interface IReadingDocument extends Document, IReading {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateReadingInput extends Omit<
  IReading,
  "course" | "lesson"
> {
  course: string;
  lesson: string;
}

export type IUpdateReadingInput = Partial<ICreateReadingInput>;
