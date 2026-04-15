import { useDeferredValue, useEffect, useMemo, useState } from "react";
import type {
  ICourse,
  ID,
  ILesson,
  IVocabulary,
  VocabGymOrderMode,
} from "@repo/types";
import { sortVocabularyByOrderMode } from "@/features/vocab-gym/services/vocab-gym-deck.service";

const ALL_COURSES_VALUE = "__all_courses__";
const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZE_OPTIONS = [10, 20, 50, 100] as const;

function createRandomSeed(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function makeDeterministicRank(seed: string, value: string): number {
  const source = `${seed}::${value}`;
  let hash = 0;

  for (let index = 0; index < source.length; index += 1) {
    hash = (hash * 31 + source.charCodeAt(index)) % 2147483647;
  }

  return hash;
}

function orderVocabulary(options: {
  items: IVocabulary[];
  orderMode: VocabGymOrderMode;
  randomSeed: string;
}): IVocabulary[] {
  if (options.orderMode !== "random") {
    return sortVocabularyByOrderMode(options.items, options.orderMode);
  }

  return [...options.items].sort((left, right) => {
    return (
      makeDeterministicRank(options.randomSeed, left._id) -
      makeDeterministicRank(options.randomSeed, right._id)
    );
  });
}

function normalizeLessonCourseId(lesson: ILesson): ID {
  return typeof lesson.course === "string" ? lesson.course : lesson.course._id;
}

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\u4e00-\u9fff]/g, "");
}

export type VocabGymBrowseFilters = {
  selectedCourseId: string;
  selectedLessonId: ID | "";
  orderMode: VocabGymOrderMode;
  query: string;
};

type SearchIndexedVocabulary = {
  item: IVocabulary;
  normalizedZh: string;
  normalizedPinyin: string;
  normalizedEnglish: string;
};

export function useVocabGymVocabularyBrowse(options: {
  courses: ICourse[];
  lessons: ILesson[];
  vocabulary: IVocabulary[];
}) {
  const [filters, setFilters] = useState<VocabGymBrowseFilters>({
    selectedCourseId: "",
    selectedLessonId: "",
    orderMode: "lesson",
    query: "",
  });
  const [randomSeed, setRandomSeed] = useState(createRandomSeed);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const deferredQuery = useDeferredValue(filters.query);

  useEffect(() => {
    if (options.courses.length < 1) {
      setFilters((current) => ({
        ...current,
        selectedCourseId: "",
      }));
      return;
    }

    setFilters((current) => {
      if (
        current.selectedCourseId &&
        (current.selectedCourseId === ALL_COURSES_VALUE ||
          options.courses.some(
            (course) => course._id === current.selectedCourseId,
          ))
      ) {
        return current;
      }

      return {
        ...current,
        selectedCourseId: options.courses[0]!._id,
      };
    });
  }, [options.courses]);

  const lessonsForCourse = useMemo(() => {
    if (
      !filters.selectedCourseId ||
      filters.selectedCourseId === ALL_COURSES_VALUE
    ) {
      return options.lessons;
    }

    return options.lessons.filter((lesson) => {
      return normalizeLessonCourseId(lesson) === filters.selectedCourseId;
    });
  }, [filters.selectedCourseId, options.lessons]);

  const searchIndexedVocabulary = useMemo<SearchIndexedVocabulary[]>(() => {
    if (options.vocabulary.length < 1) {
      return [];
    }

    return options.vocabulary.map((item) => ({
      item,
      normalizedZh: normalizeSearchText(item.titleZh),
      normalizedPinyin: normalizeSearchText(item.pinyin),
      normalizedEnglish: normalizeSearchText(item.titleEn),
    }));
  }, [options.vocabulary]);

  useEffect(() => {
    if (!filters.selectedLessonId) {
      return;
    }

    const exists = lessonsForCourse.some(
      (lesson) => lesson._id === filters.selectedLessonId,
    );

    if (!exists) {
      setFilters((current) => ({
        ...current,
        selectedLessonId: "",
      }));
    }
  }, [filters.selectedLessonId, lessonsForCourse]);

  const filtered = useMemo(() => {
    if (searchIndexedVocabulary.length < 1) {
      return [];
    }

    const query = normalizeSearchText(deferredQuery);
    const scoped: IVocabulary[] = [];

    for (const entry of searchIndexedVocabulary) {
      const item = entry.item;

      if (
        filters.selectedCourseId &&
        filters.selectedCourseId !== ALL_COURSES_VALUE &&
        item.course !== filters.selectedCourseId
      ) {
        continue;
      }

      if (
        filters.selectedLessonId &&
        item.lesson !== filters.selectedLessonId
      ) {
        continue;
      }

      if (!query) {
        scoped.push(item);
        continue;
      }

      if (
        entry.normalizedZh.includes(query) ||
        entry.normalizedPinyin.includes(query) ||
        entry.normalizedEnglish.includes(query)
      ) {
        scoped.push(item);
      }
    }

    return orderVocabulary({
      items: scoped,
      orderMode: filters.orderMode,
      randomSeed,
    });
  }, [
    filters.orderMode,
    deferredQuery,
    filters.selectedCourseId,
    filters.selectedLessonId,
    searchIndexedVocabulary,
    randomSeed,
  ]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));

  useEffect(() => {
    setPage((current) => Math.min(current, totalPages));
  }, [totalPages]);

  useEffect(() => {
    setPage(1);
  }, [
    filters.selectedCourseId,
    filters.selectedLessonId,
    filters.orderMode,
    filters.query,
  ]);

  useEffect(() => {
    setPage(1);
  }, [pageSize]);

  const pageItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filtered.slice(start, start + pageSize);
  }, [filtered, page, pageSize]);

  return {
    filters,
    setFilters,
    lessonsForCourse,
    filteredCount: filtered.length,
    page,
    setPage,
    pageSize,
    setPageSize,
    pageSizeOptions: PAGE_SIZE_OPTIONS,
    totalPages,
    pageItems,
    pageStart: filtered.length < 1 ? 0 : (page - 1) * pageSize + 1,
    pageEnd: Math.min(page * pageSize, filtered.length),
    isFilteringPending: deferredQuery !== filters.query,
    shuffle: () => {
      setRandomSeed(createRandomSeed());
      setPage(1);
    },
    allCoursesValue: ALL_COURSES_VALUE,
  };
}
