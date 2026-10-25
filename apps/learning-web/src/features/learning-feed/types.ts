import type { ICourse, IExercise, IGrammar, ILesson, IReading, IVocabulary } from "@repo/types";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";

export type LearningFeedSnapshot = {
  course: ICourse;
  lesson: ILesson;
  vocabulary: IVocabulary[];
  readings: IReading[];
  grammar: IGrammar[];
  supplementalCourse: ICourse | null;
  supplementalLesson: ILesson | null;
  supplementalVocabulary: IVocabulary | null;
  dueVocabularyIds: string[];
  mistakes: Array<{ exercise: IExercise; lesson: ILesson }>;
  suggestedExercise: IExercise | null;
  suggestedTestPaper: LearnerTestPaper | null;
  courseAttempts: number;
  recentCourseAttempts: number;
  recentCompletedLessons: number;
  courseAccuracy: number | null;
  completedLessons: number;
  totalLessons: number;
  incompleteSections: number;
};
