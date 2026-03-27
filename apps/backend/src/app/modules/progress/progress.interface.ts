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
