export type LessonAudioGenerationScope =
  | "vocabulary"
  | "reading-line"
  | "grammar-example";

export interface LessonAudioGenerationFailure {
  id: string;
  reason: string;
}

export interface LessonAudioGenerationResult {
  scope: LessonAudioGenerationScope;
  courseId: string;
  lessonId?: string;
  total: number;
  generated: number;
  reused: number;
  deduplicated: number;
  updated: number;
  skipped: number;
  failed: number;
  failures: LessonAudioGenerationFailure[];
}

export type LessonAudioGenerationJobStatus =
  | "queued"
  | "running"
  | "completed"
  | "failed";

export interface LessonAudioGenerationJobProgress {
  total: number;
  processed: number;
  generated: number;
  reused: number;
  deduplicated: number;
  updated: number;
  skipped: number;
  failed: number;
}

export interface LessonAudioGenerationRunOptions {
  retryFailureIds?: string[];
  onProgress?: (progress: LessonAudioGenerationJobProgress) => void;
}

export interface LessonAudioGenerationJob {
  jobId: string;
  scope: LessonAudioGenerationScope;
  courseId: string;
  lessonId?: string;
  voice?: string;
  forceRegenerate: boolean;
  status: LessonAudioGenerationJobStatus;
  progress: LessonAudioGenerationJobProgress;
  retryCount: number;
  createdAt: string;
  startedAt?: string;
  completedAt?: string;
  result?: LessonAudioGenerationResult;
  error?: string;
}
