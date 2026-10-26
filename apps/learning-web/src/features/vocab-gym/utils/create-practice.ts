import type { ID, VocabGymLessonSelectionMode } from "@repo/types";

export type VocabGymPracticeCourseOption = {
  id: ID;
  label: string;
  level?: number;
  order?: number;
};

export type VocabGymPracticeLessonOption = {
  id: ID;
  courseId: ID;
  label: string;
  order: number;
  courseLevel?: number;
  courseOrder?: number;
};

type PracticeLessonSelectionValidationInput = {
  selectedCourseIds: ID[];
  lessonSelectionMode: VocabGymLessonSelectionMode;
  lessonIds: ID[];
  lessonRangeStartId?: ID | null;
  lessonRangeEndId?: ID | null;
  availableLessons: VocabGymPracticeLessonOption[];
};

export type PracticeLessonSelectionValidationResult =
  | {
      valid: true;
    }
  | {
      valid: false;
      message: string;
    };

type BuildPracticeAutoNameInput = {
  targetCount: number;
  selectedCourseIds: ID[];
  lessonSelectionMode: VocabGymLessonSelectionMode;
  lessonIds: ID[];
  lessonRangeStartId?: ID | null;
  lessonRangeEndId?: ID | null;
  courseOptions: VocabGymPracticeCourseOption[];
  lessonOptions: VocabGymPracticeLessonOption[];
};

const PRACTICE_NAME_MAX_LENGTH = 96;

function slugifyPracticeName(value: string): string {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "practice";
}

export function buildPracticeRouteSegment(name: string, id: ID): string {
  return `${slugifyPracticeName(name)}-${id}`;
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function cleanCourseLabel(label: string): string {
  const cleaned = normalizeWhitespace(label);
  if (!cleaned) {
    return "Course";
  }

  const [prefix] = cleaned.split(":");
  return (prefix ?? cleaned).trim() || cleaned;
}

function toFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function compareOptionalNumbers(left: number | null, right: number | null) {
  if (left !== null && right !== null) {
    return left - right;
  }

  if (left !== null) {
    return -1;
  }

  if (right !== null) {
    return 1;
  }

  return 0;
}

function buildCourseRankById(
  lessons: VocabGymPracticeLessonOption[],
): Map<ID, number> {
  const byCourseId = new Map<
    ID,
    {
      level: number | null;
      order: number | null;
    }
  >();

  for (const lesson of lessons) {
    if (byCourseId.has(lesson.courseId)) {
      continue;
    }

    byCourseId.set(lesson.courseId, {
      level: toFiniteNumber(lesson.courseLevel),
      order: toFiniteNumber(lesson.courseOrder),
    });
  }

  const rankedCourseIds = Array.from(byCourseId.entries())
    .sort((left, right) => {
      const byLevel = compareOptionalNumbers(left[1].level, right[1].level);
      if (byLevel !== 0) {
        return byLevel;
      }

      const byOrder = compareOptionalNumbers(left[1].order, right[1].order);
      if (byOrder !== 0) {
        return byOrder;
      }

      return left[0].localeCompare(right[0]);
    })
    .map((entry) => entry[0]);

  const rankByCourseId = new Map<ID, number>();
  rankedCourseIds.forEach((courseId, index) => {
    rankByCourseId.set(courseId, index);
  });

  return rankByCourseId;
}

function compareLessons(
  left: VocabGymPracticeLessonOption,
  right: VocabGymPracticeLessonOption,
  courseRankById: Map<ID, number>,
): number {
  const leftCourseRank =
    courseRankById.get(left.courseId) ?? Number.MAX_SAFE_INTEGER;
  const rightCourseRank =
    courseRankById.get(right.courseId) ?? Number.MAX_SAFE_INTEGER;

  if (leftCourseRank !== rightCourseRank) {
    return leftCourseRank - rightCourseRank;
  }

  if (left.order !== right.order) {
    return left.order - right.order;
  }

  return left.id.localeCompare(right.id);
}

function lessonLabelById(
  lessonId: ID,
  availableLessonsById: Map<ID, VocabGymPracticeLessonOption>,
): string {
  const lesson = availableLessonsById.get(lessonId);
  if (!lesson) {
    return "Lesson";
  }

  if (Number.isFinite(lesson.order) && lesson.order > 0) {
    return `Lesson ${lesson.order}`;
  }

  const cleaned = normalizeWhitespace(lesson.label);
  return cleaned || "Lesson";
}

function buildCourseSelectionLabel(options: {
  selectedCourseIds: ID[];
  courseOptions: VocabGymPracticeCourseOption[];
}): string {
  const selectedIds = normalizeIdList(options.selectedCourseIds);
  if (selectedIds.length < 1) {
    return "Practice";
  }

  const selectedCourseOptions = options.courseOptions.filter((course) => {
    return selectedIds.includes(course.id);
  });

  if (selectedCourseOptions.length === 1) {
    return cleanCourseLabel(selectedCourseOptions[0]!.label);
  }

  const levels = selectedCourseOptions
    .map((course) => toFiniteNumber(course.level))
    .filter((value): value is number => value !== null)
    .sort((left, right) => left - right);

  if (levels.length === selectedCourseOptions.length && levels.length > 0) {
    const minLevel = levels[0]!;
    const maxLevel = levels[levels.length - 1]!;

    if (minLevel === maxLevel) {
      return `HSK ${minLevel}`;
    }

    return `HSK ${minLevel}-${maxLevel}`;
  }

  return `${selectedIds.length} course${selectedIds.length === 1 ? "" : "s"}`;
}

function buildLessonSelectionLabel(options: {
  lessonSelectionMode: VocabGymLessonSelectionMode;
  lessonIds: ID[];
  lessonRangeStartId?: ID | null;
  lessonRangeEndId?: ID | null;
  availableLessonsById: Map<ID, VocabGymPracticeLessonOption>;
}): string {
  if (options.lessonSelectionMode === "all") {
    return "All lessons";
  }

  if (options.lessonSelectionMode === "single") {
    const lessonId = normalizeIdList(options.lessonIds)[0] ?? "";
    if (!lessonId) {
      return "Single lesson";
    }

    return lessonLabelById(lessonId, options.availableLessonsById);
  }

  if (options.lessonSelectionMode === "multiple") {
    const lessonCount = normalizeIdList(options.lessonIds).length;
    return lessonCount > 0 ? `${lessonCount} lessons` : "Multiple lessons";
  }

  const startId = options.lessonRangeStartId?.trim() ?? "";
  const endId = options.lessonRangeEndId?.trim() ?? "";
  if (!startId || !endId) {
    return "Lesson range";
  }

  const startLabel = lessonLabelById(startId, options.availableLessonsById);
  const endLabel = lessonLabelById(endId, options.availableLessonsById);
  return `${startLabel} to ${endLabel}`;
}

export function normalizeIdList(values: ID[]): ID[] {
  return Array.from(
    new Set(values.map((value) => value.trim()).filter(Boolean)),
  );
}

export function sanitizePracticeName(value: string | null | undefined): string {
  const cleaned = normalizeWhitespace(value ?? "");
  if (!cleaned) {
    return "";
  }

  return cleaned.slice(0, PRACTICE_NAME_MAX_LENGTH);
}

export function validatePracticeLessonSelection(
  input: PracticeLessonSelectionValidationInput,
): PracticeLessonSelectionValidationResult {
  const selectedCourseIds = normalizeIdList(input.selectedCourseIds);
  if (selectedCourseIds.length < 1) {
    return {
      valid: false,
      message: "Select at least one course.",
    };
  }

  const selectedCourseSet = new Set(selectedCourseIds);
  const availableLessons = input.availableLessons.filter((lesson) => {
    return selectedCourseSet.has(lesson.courseId);
  });
  const availableLessonsById = new Map<ID, VocabGymPracticeLessonOption>();

  for (const lesson of availableLessons) {
    availableLessonsById.set(lesson.id, lesson);
  }

  if (input.lessonSelectionMode === "all") {
    return {
      valid: true,
    };
  }

  if (input.lessonSelectionMode === "single") {
    const selectedLessonIds = normalizeIdList(input.lessonIds);

    if (selectedLessonIds.length !== 1) {
      return {
        valid: false,
        message: "Choose one lesson for single lesson mode.",
      };
    }

    if (!availableLessonsById.has(selectedLessonIds[0]!)) {
      return {
        valid: false,
        message: "Choose a lesson from the selected course list.",
      };
    }

    return {
      valid: true,
    };
  }

  if (input.lessonSelectionMode === "multiple") {
    const selectedLessonIds = normalizeIdList(input.lessonIds);

    if (selectedLessonIds.length < 1) {
      return {
        valid: false,
        message: "Choose one or more lessons for multiple lesson mode.",
      };
    }

    const hasOutOfScopeLesson = selectedLessonIds.some((lessonId) => {
      return !availableLessonsById.has(lessonId);
    });

    if (hasOutOfScopeLesson) {
      return {
        valid: false,
        message:
          "One or more selected lessons are outside the selected courses.",
      };
    }

    return {
      valid: true,
    };
  }

  const startId = input.lessonRangeStartId?.trim() ?? "";
  const endId = input.lessonRangeEndId?.trim() ?? "";

  if (!startId || !endId) {
    return {
      valid: false,
      message: "Choose both start and end lessons for range mode.",
    };
  }

  const startLesson = availableLessonsById.get(startId);
  const endLesson = availableLessonsById.get(endId);
  if (!startLesson || !endLesson) {
    return {
      valid: false,
      message: "Range lessons must be inside the selected courses.",
    };
  }

  const courseRankById = buildCourseRankById(availableLessons);
  const orderedLessons = [...availableLessons].sort((left, right) => {
    return compareLessons(left, right, courseRankById);
  });
  const startIndex = orderedLessons.findIndex(
    (lesson) => lesson.id === startId,
  );
  const endIndex = orderedLessons.findIndex((lesson) => lesson.id === endId);

  if (startIndex < 0 || endIndex < 0) {
    return {
      valid: false,
      message: "Selected range lessons are not available.",
    };
  }

  if (startIndex > endIndex) {
    return {
      valid: false,
      message:
        "Start lesson must come before end lesson. Reversed ranges are not allowed.",
    };
  }

  return {
    valid: true,
  };
}

export function buildPracticeAutoName(
  input: BuildPracticeAutoNameInput,
): string {
  const selectedCourseIds = normalizeIdList(input.selectedCourseIds);
  const selectedCourseSet = new Set(selectedCourseIds);
  const selectedLessons = input.lessonOptions.filter((lesson) => {
    return selectedCourseSet.has(lesson.courseId);
  });
  const availableLessonsById = new Map<ID, VocabGymPracticeLessonOption>();

  for (const lesson of selectedLessons) {
    availableLessonsById.set(lesson.id, lesson);
  }

  const courseLabel = buildCourseSelectionLabel({
    selectedCourseIds,
    courseOptions: input.courseOptions,
  });
  const lessonLabel = buildLessonSelectionLabel({
    lessonSelectionMode: input.lessonSelectionMode,
    lessonIds: input.lessonIds,
    lessonRangeStartId: input.lessonRangeStartId,
    lessonRangeEndId: input.lessonRangeEndId,
    availableLessonsById,
  });

  const safeTargetCount = Math.max(1, Math.trunc(input.targetCount));
  const autoName = `${courseLabel} - ${lessonLabel} (${safeTargetCount} words)`;

  return sanitizePracticeName(autoName) || "Practice";
}
