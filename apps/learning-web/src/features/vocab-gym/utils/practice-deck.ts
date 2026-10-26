import type {
  ID,
  ILesson,
  IVocabGymPracticeConfig,
  IVocabulary,
} from "@repo/types";
import { sortVocabularyByOrderMode } from "@/features/vocab-gym/services/vocab-gym-deck.service";

function makeDeterministicRank(seed: string, value: string): number {
  const source = `${seed}::${value}`;
  let hash = 0;

  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) % 2147483647;
  }

  return hash;
}

function normalizeLessonCourseId(lesson: ILesson): ID {
  return typeof lesson.course === "string" ? lesson.course : lesson.course._id;
}

function resolveLessonCourseRank(lesson: ILesson): [number, number, string] {
  if (typeof lesson.course === "string") {
    return [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, lesson.course];
  }

  return [lesson.course.level, lesson.course.order, lesson.course._id];
}

function orderByPractice(
  items: IVocabulary[],
  practice: IVocabGymPracticeConfig,
): IVocabulary[] {
  const vocabularyById = new Map(items.map((item) => [item._id, item]));
  const savedOrder = practice.vocabularyOrder ?? [];
  if (savedOrder.length > 0) {
    const ordered = savedOrder
      .map((vocabularyId) => vocabularyById.get(vocabularyId))
      .filter((item): item is IVocabulary => Boolean(item));
    const savedIds = new Set(savedOrder);
    const remaining = items.filter((item) => !savedIds.has(item._id));

    return [
      ...ordered,
      ...orderByPractice(remaining, {
        ...practice,
        vocabularyOrder: undefined,
      }),
    ];
  }

  if (practice.orderMode !== "random") {
    return sortVocabularyByOrderMode(items, practice.orderMode);
  }

  return [...items].sort((left, right) => {
    return (
      makeDeterministicRank(`${practice.id}:${practice.updatedAt}`, left._id) -
      makeDeterministicRank(`${practice.id}:${practice.updatedAt}`, right._id)
    );
  });
}

export function resolvePracticeLessonIds(options: {
  practice: IVocabGymPracticeConfig;
  lessons?: ILesson[];
}): ID[] {
  if (options.practice.lessonSelectionMode === "all") {
    return [];
  }

  if (options.practice.lessonSelectionMode === "single") {
    const lessonId = options.practice.lessonIds[0];
    return lessonId ? [lessonId] : [];
  }

  if (options.practice.lessonSelectionMode === "multiple") {
    return Array.from(
      new Set(
        options.practice.lessonIds.map((id) => id.trim()).filter(Boolean),
      ),
    );
  }

  const startId = options.practice.lessonRangeStartId?.trim() ?? "";
  const endId = options.practice.lessonRangeEndId?.trim() ?? "";

  if (!startId || !endId) {
    return [];
  }

  if (!options.lessons || options.lessons.length < 1) {
    return [];
  }

  const lessonsInPracticeCourses = options.lessons.filter((lesson) => {
    return options.practice.courseIds.includes(normalizeLessonCourseId(lesson));
  });

  const orderedLessons = [...lessonsInPracticeCourses].sort((left, right) => {
    const leftCourseRank = resolveLessonCourseRank(left);
    const rightCourseRank = resolveLessonCourseRank(right);

    if (leftCourseRank[0] !== rightCourseRank[0]) {
      return leftCourseRank[0] - rightCourseRank[0];
    }

    if (leftCourseRank[1] !== rightCourseRank[1]) {
      return leftCourseRank[1] - rightCourseRank[1];
    }

    if (leftCourseRank[2] !== rightCourseRank[2]) {
      return leftCourseRank[2].localeCompare(rightCourseRank[2]);
    }

    if (left.order !== right.order) {
      return left.order - right.order;
    }

    return left._id.localeCompare(right._id);
  });

  const startIndex = orderedLessons.findIndex(
    (lesson) => lesson._id === startId,
  );
  const endIndex = orderedLessons.findIndex((lesson) => lesson._id === endId);

  if (startIndex < 0 || endIndex < 0) {
    return [];
  }

  const from = Math.min(startIndex, endIndex);
  const to = Math.max(startIndex, endIndex);
  return orderedLessons.slice(from, to + 1).map((lesson) => lesson._id);
}

export function filterPracticeVocabulary(options: {
  practice: IVocabGymPracticeConfig;
  vocabularyPool: IVocabulary[];
  lessonsPool?: ILesson[];
}): IVocabulary[] {
  const selectedCourseIds = new Set(
    options.practice.courseIds.map((id) => id.trim()).filter(Boolean),
  );
  const lessonIds = resolvePracticeLessonIds({
    practice: options.practice,
    lessons: options.lessonsPool,
  });
  const lessonSet = new Set(lessonIds);

  const filteredByCourse = options.vocabularyPool.filter((item) => {
    return selectedCourseIds.has(item.course);
  });

  const filtered = lessonSet.size
    ? filteredByCourse.filter((item) => lessonSet.has(item.lesson))
    : filteredByCourse;

  return filtered;
}

export function buildPracticeDeck(options: {
  practice: IVocabGymPracticeConfig;
  vocabularyPool: IVocabulary[];
  lessonsPool?: ILesson[];
}): IVocabulary[] {
  const filtered = filterPracticeVocabulary(options);
  const ordered = orderByPractice(filtered, options.practice);

  const limit = Math.max(1, Math.trunc(options.practice.targetCount));
  return ordered.slice(0, limit);
}
