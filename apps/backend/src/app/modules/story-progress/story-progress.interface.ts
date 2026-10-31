import { Document, Types } from "mongoose";

export interface IStoryProgress {
  userId: string; // Firebase UID
  story: Types.ObjectId;
  lastChapterNumber: number;
  completedChapterNumbers: number[];
  scrollProgressByChapter: Map<string, number>; // chapterNumber -> 0-100
  lastReadAt: Date;
  totalReadingTimeMs: number;
}

export interface IStoryProgressDocument extends Document, IStoryProgress {
  createdAt: Date;
  updatedAt: Date;
}

export interface IUpsertProgressInput {
  storyId: string;
  chapterNumber?: number;
  scrollProgress?: number;
  additionalTimeMs?: number;
  markCompleted?: boolean;
}
