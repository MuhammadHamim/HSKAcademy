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

export type LearnerActivityContext = {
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
};

export type LearnerActivitySession = {
  sessionId: string;
  startedAt: string;
  lastActivityAt: string;
};

export type AdminActivitySummary = {
  userId: string;
  userName: string;
  userEmail: string;
  totalSeconds: number;
  sessionCount: number;
  lastActivityAt: string;
  isActive: boolean;
  currentContext?: LearnerActivityContext;
};

export type AdminActivitySegment = LearnerActivityContext & {
  startedAt: string;
  endedAt?: string;
  durationSeconds: number;
};

export type AdminActivitySession = LearnerActivitySession & {
  userId: string;
  userName: string;
  userEmail: string;
  endedAt?: string;
  durationSeconds: number;
  currentContext?: LearnerActivityContext;
  segments: AdminActivitySegment[];
};
