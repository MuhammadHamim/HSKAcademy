import type { ICourse, IExercise, ILesson, IReading, IVocabulary } from "@repo/types";
import type { LearnerTestPaper } from "@/features/test-papers/services/firestore-test-paper.service";

export type LearningFeedSnapshot = {
  course: ICourse;
  lesson: ILesson;
  vocabulary: IVocabulary[];
  readings: IReading[];
  supplementalCourse: ICourse | null;
  supplementalLesson: ILesson | null;
  supplementalVocabulary: IVocabulary | null;
  dueVocabularyIds: string[];
  missedExercise: IExercise | null;
  suggestedExercise: IExercise | null;
  suggestedTestPaper: LearnerTestPaper | null;
  courseAttempts: number;
  completedLessons: number;
  totalLessons: number;
  incompleteSections: number;
};
