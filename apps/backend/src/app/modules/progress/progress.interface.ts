export interface ITrackLessonTabProgressInput {
  course: string;
  lesson: string;
  tab: string;
  completed?: boolean;
}

export interface ITrackExerciseAttemptInput {
  course: string;
  lesson: string;
  exercise: string;
  section: string;
  correct: boolean;
}

export interface ITrackExerciseAttemptBatchItemInput {
  exercise: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt?: string;
}

export interface ITrackExerciseAttemptBatchInput {
  course: string;
  lesson: string;
  attempts: ITrackExerciseAttemptBatchItemInput[];
}

export interface IMarkLessonCompleteInput {
  course: string;
  lesson: string;
  completed?: boolean;
}

export type ProgressTabKey =
  | "vocabulary"
  | "reading"
  | "grammar"
  | "characters"
  | "flashcards"
  | "exercises";

export interface IProgressLessonSummary {
  lesson: string;
  tabMask: number;
  completedTabs: ProgressTabKey[];
  completedCount: number;
  totalTabs: number;
  percent: number;
  totalAttempts: number;
  totalCorrectAttempts: number;
  answeredExercises: number;
  lastAttemptAt?: string;
  markedCompleteAt?: string;
  updatedAt: string;
}

export interface IProgressCourseSummary {
  course: string;
  lastVisitedLesson?: string;
  lessons: IProgressLessonSummary[];
  updatedAt: string;
}

export interface IProgressLessonExerciseStats {
  exercise: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
}

export interface IProgressLessonDetail extends IProgressLessonSummary {
  course: string;
  exercises: IProgressLessonExerciseStats[];
}
