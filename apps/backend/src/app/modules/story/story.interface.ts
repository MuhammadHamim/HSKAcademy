import { Document } from "mongoose";

export type StoryGenre =
  | "slice-of-life"
  | "mystery"
  | "romance"
  | "sci-fi"
  | "historical"
  | "wuxia"
  | "adventure"
  | "horror"
  | "comedy"
  | "other";

export type StoryPublishStatus = "draft" | "published";

export interface IStory {
  slug: string;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  hskLevel: number; // 1-9
  genre: StoryGenre;
  coverImageUrl?: string;
  coverImagePublicId?: string;
  description: string;
  descriptionZh?: string;
  totalChapters: number;
  publishStatus: StoryPublishStatus;
  tags: string[];
  isFeatured: boolean;
  difficultyNote?: string;
  readingTimeMinutes?: number;
}

export interface IStoryDocument extends Document, IStory {
  createdAt: Date;
  updatedAt: Date;
}

export interface ICreateStoryInput extends IStory {}
export type IUpdateStoryInput = Partial<ICreateStoryInput>;
