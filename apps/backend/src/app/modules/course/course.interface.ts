import { Document } from "mongoose";

export interface ICourse {
  name: string;
  slug: string;
  level: number;
  titleZh: string;
  titleEn: string;
  titlePinyin: string;
  description: string;
  isPublished: boolean;
  order: number;
}

export interface ICourseDocument extends Document, ICourse {
  createdAt: Date;
  updatedAt: Date;
}

export type ICreateCourseInput = ICourse;
export type IUpdateCourseInput = Partial<ICreateCourseInput>;
