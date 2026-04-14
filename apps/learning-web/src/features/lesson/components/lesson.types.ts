import type {
  ICourse,
  ILesson,
  IVocabulary,
  IReading,
  IGrammar,
  IExercise,
  LessonCharacter,
} from "@repo/types";

export type LessonLoaderData = {
  course: ICourse;
  lessons: Array<Pick<ILesson, "_id" | "order">>;
  lesson: ILesson;
  vocabulary: IVocabulary[];
  exercises?: IExercise[];
  readings?: IReading[];
  grammar?: IGrammar[];
  characters?: LessonCharacter[];
};
