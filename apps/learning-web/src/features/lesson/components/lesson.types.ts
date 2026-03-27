import type {
  ICourse,
  ILesson,
  IVocabulary,
  IReading,
  IGrammar,
  IExercise,
} from "@repo/types";
import type { CulturePayload, LessonCharacter } from "@repo/queries";

export type LessonLoaderData = {
  course: ICourse;
  lessons: ILesson[];
  lesson: ILesson;
  vocabulary: IVocabulary[];
  readings: IReading[];
  grammar: IGrammar[];
  exercises: IExercise[];
  characters: LessonCharacter[];
  culture: CulturePayload;
};
