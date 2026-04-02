import type {
  ICourse,
  ILesson,
  IVocabulary,
  IReading,
  IGrammar,
  IExercise,
} from "@repo/types";
import type { LessonCharacter } from "@repo/queries";

export type LessonLoaderData = {
  course: ICourse;
  lessons: ILesson[];
  lesson: ILesson;
  vocabulary: IVocabulary[];
  exercises?: IExercise[];
  readings?: IReading[];
  grammar?: IGrammar[];
  characters?: LessonCharacter[];
};
