import { Document } from "mongoose";

export type ActivitySection =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "characters"
  | "flashcards"
  | "exercises"
  | "other";

export type ActivityDeviceCategory =
  | "mobile"
  | "tablet"
  | "desktop"
  | "unknown";
export type ActivityClientType = "app" | "browser";

export interface ActivityContext {
  deviceCategory?: ActivityDeviceCategory;
  clientType?: ActivityClientType;
  routePath?: string;
  courseId?: string;
  courseSlug?: string;
  lessonId?: string;
  lessonOrder?: number;
  lessonTitle?: string;
  section?: ActivitySection;
  sectionLabel?: string;
}

export interface ActivitySegment extends ActivityContext {
  startedAt: Date;
  endedAt?: Date;
  durationSeconds: number;
}

export interface IActivitySession {
  sessionId: string;
  userId: string;
  userName: string;
  userEmail: string;
  startedAt: Date;
  lastActivityAt: Date;
  endedAt?: Date;
  durationSeconds: number;
  currentContext?: ActivityContext;
  segments: ActivitySegment[];
  expiresAt: Date;
}

export interface IActivitySessionDocument extends Document, IActivitySession {}

export interface IActivityUser {
  userId: string;
  userName: string;
  userEmail: string;
  totalSeconds: number;
  sessionCount: number;
  isActive: boolean;
  lastActivityAt: Date;
  currentContext?: ActivityContext;
}

export interface IActivityUserDocument extends Document, IActivityUser {}

export interface ActivityWriteInput {
  sessionId: string;
  context?: ActivityContext;
  resume?: boolean;
}

export interface ActivityListQuery {
  page?: number;
  limit?: number;
  search?: string;
  from?: string;
  to?: string;
}
