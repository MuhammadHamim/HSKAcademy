import type {
  ICourse,
  IExercise,
  IGrammar,
  ILesson,
  LessonCharacter,
  IReading,
  IVocabulary,
} from "@repo/types";
import {
  fetchPublishedCourseBySlug,
  fetchPublishedLessonsByCourseId,
} from "@/features/course/services/firestore-course.service";
import {
  fetchLessonExercisesByLessonId,
  fetchLessonGrammarByLessonId,
  fetchLessonReadingsByLessonId,
  fetchLessonVocabularyByLessonId,
} from "@/features/lesson/services/firestore-lesson-content.service";

export type FirestoreLessonBootstrapIncludeMode = "all" | "entry";
export type FirestoreLessonBootstrapLessonItem = Pick<ILesson, "_id" | "order">;

export type FirestoreLessonBootstrapPayload = {
  course: ICourse;
  lessons: FirestoreLessonBootstrapLessonItem[];
  lesson: ILesson;
  vocabulary: IVocabulary[];
  exercises: IExercise[];
  characters: LessonCharacter[];
  readings?: IReading[];
  grammar?: IGrammar[];
};

function normalizeLessonBootstrapIncludeMode(
  include: FirestoreLessonBootstrapIncludeMode | undefined,
): FirestoreLessonBootstrapIncludeMode {
  return include === "entry" ? "entry" : "all";
}

function buildLessonCharactersFromVocabulary(
  vocabulary: IVocabulary[],
): LessonCharacter[] {
  const uniqueCharacters = new Map<string, string>();

  for (const item of vocabulary) {
    const text = typeof item.titleZh === "string" ? item.titleZh : "";
    const pinyin = typeof item.pinyin === "string" ? item.pinyin.trim() : "";

    for (const char of text) {
      if (!uniqueCharacters.has(char)) {
        uniqueCharacters.set(char, pinyin);
      }
    }
  }

  return Array.from(uniqueCharacters.entries()).map(([char, syllables]) => ({
    char,
    ...(syllables
      ? {
          pinyin: syllables,
        }
      : {}),
  }));
}

export async function fetchLessonBootstrapFromFirestore(
  courseSlug: string,
  lessonOrder: number,
  options?: {
    include?: FirestoreLessonBootstrapIncludeMode;
    source?: "cache-first" | "server";
  },
): Promise<FirestoreLessonBootstrapPayload> {
  const normalizedSlug = courseSlug.trim();
  if (!normalizedSlug) {
    throw new Error("Course slug is required.");
  }

  if (!Number.isFinite(lessonOrder) || lessonOrder < 1) {
    throw new Error("Lesson order must be a positive integer.");
  }

  const includeMode = normalizeLessonBootstrapIncludeMode(options?.include);

  const course = await fetchPublishedCourseBySlug(normalizedSlug, {
    source: options?.source,
  });
  const lessons = await fetchPublishedLessonsByCourseId(course._id, {
    source: options?.source,
  });

  const lesson = lessons.find((item) => item.order === lessonOrder);
  if (!lesson) {
    throw new Error("Lesson not found.");
  }

  const [vocabulary, exercises] = await Promise.all([
    fetchLessonVocabularyByLessonId(lesson._id, { source: options?.source }),
    fetchLessonExercisesByLessonId(lesson._id, { source: options?.source }),
  ]);

  const basePayload: FirestoreLessonBootstrapPayload = {
    course,
    lessons: lessons.map((item) => ({
      _id: item._id,
      order: item.order,
    })),
    lesson,
    vocabulary,
    exercises,
    characters: buildLessonCharactersFromVocabulary(vocabulary),
  };

  if (includeMode === "entry") {
    return basePayload;
  }

  const [readings, grammar] = await Promise.all([
    fetchLessonReadingsByLessonId(lesson._id, { source: options?.source }),
    fetchLessonGrammarByLessonId(lesson._id, { source: options?.source }),
  ]);

  return {
    ...basePayload,
    readings,
    grammar,
  };
}
