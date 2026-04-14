import type {
  IMarkLessonCompletePayload,
  IProgressCourseSummary,
  IProgressLessonDetail,
  IProgressLessonExerciseStats,
  IProgressLessonSummary,
  ITrackExerciseAttemptBatchPayload,
  ITrackLessonTabProgressPayload,
  ProgressTabKey,
} from "@repo/types";
import { Timestamp, doc, getDoc, runTransaction } from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

const USERS_COLLECTION = "users";
const USER_PROGRESS_SUBCOLLECTION = "progress";

const TRACKABLE_TABS: readonly ProgressTabKey[] = [
  "vocabulary",
  "reading",
  "grammar",
  "characters",
  "flashcards",
  "exercises",
] as const;

const TAB_INDEX_BY_KEY = TRACKABLE_TABS.reduce(
  (acc, tab, index) => {
    acc[tab] = index;
    return acc;
  },
  {} as Record<ProgressTabKey, number>,
);

type FirestoreProgressExercise = {
  section?: unknown;
  attempts?: unknown;
  correctAttempts?: unknown;
  lastResult?: unknown;
  lastSubmittedAt?: unknown;
};

type FirestoreProgressLesson = {
  tabMask?: unknown;
  markedCompleteAt?: unknown;
  updatedAt?: unknown;
  exercises?: unknown;
};

type FirestoreCompletedTab = {
  lesson?: unknown;
  tab?: unknown;
};

type FirestoreLegacyExerciseAttempt = {
  lesson?: unknown;
  exercise?: unknown;
  section?: unknown;
  attempts?: unknown;
  correctAttempts?: unknown;
  lastResult?: unknown;
  lastSubmittedAt?: unknown;
};

type FirestoreProgressCourse = {
  user?: unknown;
  course?: unknown;
  lastVisitedLesson?: unknown;
  lessons?: unknown;
  completedTabs?: unknown;
  exerciseAttempts?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type NormalizedExerciseState = {
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
};

type NormalizedLessonState = {
  tabMask: number;
  markedCompleteAt?: string;
  updatedAt: string;
  exercises: Record<string, NormalizedExerciseState>;
};

type NormalizedProgressState = {
  user: string;
  course: string;
  lastVisitedLesson?: string;
  lessons: Record<string, NormalizedLessonState>;
  createdAt: string;
  updatedAt: string;
};

type NormalizedBatchAttemptItem = {
  exerciseId: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: string;
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  const normalized = normalizeString(value);
  if (!normalized) {
    throw new Error(`${fieldName} is required.`);
  }

  return normalized;
}

function normalizeInteger(value: unknown): number | null {
  const numericValue =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numericValue) || !Number.isInteger(numericValue)) {
    return null;
  }

  return numericValue;
}

function clampPositiveInt(value: unknown, fallback: number): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function clampNonNegativeInt(value: unknown): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 0) {
    return 0;
  }

  return parsed;
}

function requireBoundedInteger(
  value: unknown,
  fieldName: string,
  min: number,
  max: number,
): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < min || parsed > max) {
    throw new Error(
      `${fieldName} must be an integer between ${min} and ${max}.`,
    );
  }

  return parsed;
}

function normalizeBoolean(value: unknown, fallback = false): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") {
      return true;
    }

    if (normalized === "false") {
      return false;
    }
  }

  return fallback;
}

function normalizeTimestamp(value: unknown, fallbackIso: string): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }

  if (value instanceof Date) {
    return value.toISOString();
  }

  if (typeof value === "string") {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString();
    }
  }

  return fallbackIso;
}

function normalizeOptionalTimestamp(value: unknown): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }

  const fallbackIso = new Date().toISOString();
  const normalized = normalizeTimestamp(value, fallbackIso);
  return normalized || undefined;
}

function normalizeTrackableTab(value: string): ProgressTabKey | null {
  const normalized = value.trim().toLowerCase();

  return TRACKABLE_TABS.includes(normalized as ProgressTabKey)
    ? (normalized as ProgressTabKey)
    : null;
}

function tabToBit(tab: string): number {
  const normalizedTab = normalizeTrackableTab(tab);
  if (!normalizedTab) {
    return 0;
  }

  return 1 << TAB_INDEX_BY_KEY[normalizedTab];
}

function maskToTabs(mask: number): ProgressTabKey[] {
  return TRACKABLE_TABS.filter((tab) =>
    Boolean(mask & (1 << TAB_INDEX_BY_KEY[tab])),
  );
}

function latestTimestampIso(left?: string, right?: string): string | undefined {
  if (!left) {
    return right;
  }

  if (!right) {
    return left;
  }

  return new Date(right).getTime() > new Date(left).getTime() ? right : left;
}

function createEmptyLessonState(fallbackIso: string): NormalizedLessonState {
  return {
    tabMask: 0,
    updatedAt: fallbackIso,
    exercises: {},
  };
}

function normalizeExerciseState(
  value: unknown,
  fallbackIso: string,
): NormalizedExerciseState | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const rawExercise = value as FirestoreProgressExercise;
  const section = normalizeString(rawExercise.section);
  if (!section) {
    return null;
  }

  const attempts = clampPositiveInt(rawExercise.attempts, 1);
  const correctAttempts = clampNonNegativeInt(rawExercise.correctAttempts);

  return {
    section,
    attempts,
    correctAttempts,
    lastResult: normalizeBoolean(rawExercise.lastResult, false),
    lastSubmittedAt: normalizeTimestamp(
      rawExercise.lastSubmittedAt,
      fallbackIso,
    ),
  };
}

function normalizeExercisesMap(
  value: unknown,
  fallbackIso: string,
): Record<string, NormalizedExerciseState> {
  const mapped: Record<string, NormalizedExerciseState> = {};

  if (!value || typeof value !== "object") {
    return mapped;
  }

  for (const [exerciseId, exerciseValue] of Object.entries(
    value as Record<string, unknown>,
  )) {
    const normalizedExerciseId = normalizeString(exerciseId);
    if (!normalizedExerciseId) {
      continue;
    }

    const normalizedExercise = normalizeExerciseState(
      exerciseValue,
      fallbackIso,
    );
    if (!normalizedExercise) {
      continue;
    }

    mapped[normalizedExerciseId] = normalizedExercise;
  }

  return mapped;
}

function normalizeLessonState(
  value: unknown,
  fallbackIso: string,
): NormalizedLessonState {
  if (!value || typeof value !== "object") {
    return createEmptyLessonState(fallbackIso);
  }

  const rawLesson = value as FirestoreProgressLesson;
  const parsedMask = normalizeInteger(rawLesson.tabMask);
  const tabMask = parsedMask === null || parsedMask < 0 ? 0 : parsedMask;
  const updatedAt = normalizeTimestamp(rawLesson.updatedAt, fallbackIso);

  return {
    tabMask,
    ...(normalizeOptionalTimestamp(rawLesson.markedCompleteAt)
      ? {
          markedCompleteAt: normalizeTimestamp(
            rawLesson.markedCompleteAt,
            updatedAt,
          ),
        }
      : {}),
    updatedAt,
    exercises: normalizeExercisesMap(rawLesson.exercises, updatedAt),
  };
}

function ensureLessonState(
  lessons: Record<string, NormalizedLessonState>,
  lessonId: string,
  fallbackIso: string,
): NormalizedLessonState {
  if (!lessons[lessonId]) {
    lessons[lessonId] = createEmptyLessonState(fallbackIso);
  }

  return lessons[lessonId];
}

function applyLegacyCompletedTabs(
  lessons: Record<string, NormalizedLessonState>,
  completedTabs: unknown,
  fallbackIso: string,
): void {
  if (!Array.isArray(completedTabs)) {
    return;
  }

  for (const item of completedTabs) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const rawTab = item as FirestoreCompletedTab;
    const lessonId = normalizeString(rawTab.lesson);
    const tab = normalizeString(rawTab.tab);
    if (!lessonId || !tab) {
      continue;
    }

    const bit = tabToBit(tab);
    if (bit <= 0) {
      continue;
    }

    const lessonState = ensureLessonState(lessons, lessonId, fallbackIso);
    lessonState.tabMask |= bit;
    lessonState.updatedAt = fallbackIso;
  }
}

function applyLegacyExerciseAttempts(
  lessons: Record<string, NormalizedLessonState>,
  exerciseAttempts: unknown,
  fallbackIso: string,
): void {
  if (!Array.isArray(exerciseAttempts)) {
    return;
  }

  for (const item of exerciseAttempts) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const rawAttempt = item as FirestoreLegacyExerciseAttempt;
    const lessonId = normalizeString(rawAttempt.lesson);
    const exerciseId = normalizeString(rawAttempt.exercise);
    const section = normalizeString(rawAttempt.section);

    if (!lessonId || !exerciseId || !section) {
      continue;
    }

    const attempts = clampPositiveInt(rawAttempt.attempts, 1);
    const correctAttempts = clampNonNegativeInt(rawAttempt.correctAttempts);
    const lastSubmittedAt = normalizeTimestamp(
      rawAttempt.lastSubmittedAt,
      fallbackIso,
    );

    const lessonState = ensureLessonState(lessons, lessonId, fallbackIso);
    const existingExercise = lessonState.exercises[exerciseId];

    if (existingExercise) {
      existingExercise.attempts = Math.max(existingExercise.attempts, attempts);
      existingExercise.correctAttempts = Math.max(
        existingExercise.correctAttempts,
        correctAttempts,
      );
      existingExercise.lastResult = normalizeBoolean(
        rawAttempt.lastResult,
        existingExercise.lastResult,
      );
      existingExercise.section = section;
      existingExercise.lastSubmittedAt =
        latestTimestampIso(existingExercise.lastSubmittedAt, lastSubmittedAt) ??
        existingExercise.lastSubmittedAt;
    } else {
      lessonState.exercises[exerciseId] = {
        section,
        attempts,
        correctAttempts,
        lastResult: normalizeBoolean(rawAttempt.lastResult, false),
        lastSubmittedAt,
      };
    }

    lessonState.updatedAt =
      latestTimestampIso(lessonState.updatedAt, lastSubmittedAt) ??
      lessonState.updatedAt;
  }
}

function normalizeLessonsMap(
  rawLessons: unknown,
  fallbackIso: string,
): Record<string, NormalizedLessonState> {
  const lessons: Record<string, NormalizedLessonState> = {};

  if (!rawLessons || typeof rawLessons !== "object") {
    return lessons;
  }

  for (const [lessonId, lessonValue] of Object.entries(
    rawLessons as Record<string, unknown>,
  )) {
    const normalizedLessonId = normalizeString(lessonId);
    if (!normalizedLessonId) {
      continue;
    }

    lessons[normalizedLessonId] = normalizeLessonState(
      lessonValue,
      fallbackIso,
    );
  }

  return lessons;
}

function createDefaultProgressState(
  userId: string,
  courseId: string,
  nowIso: string,
): NormalizedProgressState {
  return {
    user: userId,
    course: courseId,
    lessons: {},
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

function normalizeProgressState(
  value: unknown,
  userId: string,
  courseId: string,
  nowIso: string,
): NormalizedProgressState {
  if (!value || typeof value !== "object") {
    return createDefaultProgressState(userId, courseId, nowIso);
  }

  const rawProgress = value as FirestoreProgressCourse;
  const createdAt = normalizeTimestamp(rawProgress.createdAt, nowIso);
  const updatedAt = normalizeTimestamp(rawProgress.updatedAt, createdAt);

  const lessons = normalizeLessonsMap(rawProgress.lessons, updatedAt);
  applyLegacyCompletedTabs(lessons, rawProgress.completedTabs, updatedAt);
  applyLegacyExerciseAttempts(lessons, rawProgress.exerciseAttempts, updatedAt);

  const lastVisitedLesson = normalizeString(rawProgress.lastVisitedLesson);

  return {
    user: normalizeString(rawProgress.user) || userId,
    course: normalizeString(rawProgress.course) || courseId,
    ...(lastVisitedLesson ? { lastVisitedLesson } : {}),
    lessons,
    createdAt,
    updatedAt,
  };
}

function serializeProgressState(
  state: NormalizedProgressState,
): Record<string, unknown> {
  const lessons: Record<string, unknown> = {};

  for (const [lessonId, lesson] of Object.entries(state.lessons)) {
    const exercises: Record<string, unknown> = {};

    for (const [exerciseId, exercise] of Object.entries(lesson.exercises)) {
      exercises[exerciseId] = {
        section: exercise.section,
        attempts: exercise.attempts,
        correctAttempts: exercise.correctAttempts,
        lastResult: exercise.lastResult,
        lastSubmittedAt: exercise.lastSubmittedAt,
      };
    }

    lessons[lessonId] = {
      tabMask: lesson.tabMask,
      ...(lesson.markedCompleteAt
        ? {
            markedCompleteAt: lesson.markedCompleteAt,
          }
        : {}),
      updatedAt: lesson.updatedAt,
      exercises,
    };
  }

  return {
    user: state.user,
    course: state.course,
    ...(state.lastVisitedLesson
      ? {
          lastVisitedLesson: state.lastVisitedLesson,
        }
      : {}),
    lessons,
    createdAt: state.createdAt,
    updatedAt: state.updatedAt,
  };
}

function toLessonSummary(
  lessonId: string,
  lesson: NormalizedLessonState,
): IProgressLessonSummary {
  const completedTabs = maskToTabs(lesson.tabMask);

  let totalAttempts = 0;
  let totalCorrectAttempts = 0;
  let lastAttemptAt: string | undefined;

  for (const exercise of Object.values(lesson.exercises)) {
    totalAttempts += clampPositiveInt(exercise.attempts, 1);
    totalCorrectAttempts += clampNonNegativeInt(exercise.correctAttempts);
    lastAttemptAt = latestTimestampIso(lastAttemptAt, exercise.lastSubmittedAt);
  }

  const completedCount = completedTabs.length;
  const totalTabs = TRACKABLE_TABS.length;

  return {
    lesson: lessonId,
    tabMask: lesson.tabMask,
    completedTabs,
    completedCount,
    totalTabs,
    percent: Math.round((completedCount / totalTabs) * 100),
    totalAttempts,
    totalCorrectAttempts,
    answeredExercises: Object.keys(lesson.exercises).length,
    ...(lastAttemptAt ? { lastAttemptAt } : {}),
    ...(lesson.markedCompleteAt
      ? {
          markedCompleteAt: lesson.markedCompleteAt,
        }
      : {}),
    updatedAt: lesson.updatedAt,
  };
}

function toLessonExerciseStats(
  lesson: NormalizedLessonState,
): IProgressLessonExerciseStats[] {
  const exercises: IProgressLessonExerciseStats[] = [];

  for (const [exerciseId, exercise] of Object.entries(lesson.exercises)) {
    exercises.push({
      exercise: exerciseId,
      section: exercise.section,
      attempts: exercise.attempts,
      correctAttempts: exercise.correctAttempts,
      lastResult: exercise.lastResult,
      lastSubmittedAt: exercise.lastSubmittedAt,
    });
  }

  exercises.sort(
    (left, right) =>
      new Date(right.lastSubmittedAt).getTime() -
      new Date(left.lastSubmittedAt).getTime(),
  );

  return exercises;
}

function toLessonDetail(
  courseId: string,
  lessonId: string,
  lesson: NormalizedLessonState,
): IProgressLessonDetail {
  return {
    course: courseId,
    ...toLessonSummary(lessonId, lesson),
    exercises: toLessonExerciseStats(lesson),
  };
}

function toCourseSummary(
  state: NormalizedProgressState,
): IProgressCourseSummary {
  const lessons = Object.entries(state.lessons)
    .map(([lessonId, lesson]) => toLessonSummary(lessonId, lesson))
    .sort(
      (left, right) =>
        new Date(right.updatedAt).getTime() -
        new Date(left.updatedAt).getTime(),
    );

  return {
    course: state.course,
    ...(state.lastVisitedLesson
      ? {
          lastVisitedLesson: state.lastVisitedLesson,
        }
      : {}),
    lessons,
    updatedAt: state.updatedAt,
  };
}

function getProgressDocumentRef(userId: string, courseId: string) {
  return doc(
    firestoreDb,
    USERS_COLLECTION,
    userId,
    USER_PROGRESS_SUBCOLLECTION,
    courseId,
  );
}

function ensureProgressScope(userId: string, courseId: string): void {
  if (!normalizeString(userId)) {
    throw new Error("User is required.");
  }

  if (!normalizeString(courseId)) {
    throw new Error("Course is required.");
  }
}

async function readProgressState(
  userId: string,
  courseId: string,
): Promise<NormalizedProgressState | null> {
  const progressRef = getProgressDocumentRef(userId, courseId);
  const snapshot = await getDoc(progressRef);

  if (!snapshot.exists()) {
    return null;
  }

  const nowIso = new Date().toISOString();
  return normalizeProgressState(snapshot.data(), userId, courseId, nowIso);
}

async function mutateProgressState<T>(options: {
  userId: string;
  courseId: string;
  mutate: (state: NormalizedProgressState, nowIso: string) => T;
}): Promise<T> {
  const progressRef = getProgressDocumentRef(options.userId, options.courseId);

  return runTransaction(firestoreDb, async (transaction) => {
    const snapshot = await transaction.get(progressRef);
    const nowIso = new Date().toISOString();
    const state = normalizeProgressState(
      snapshot.exists() ? snapshot.data() : undefined,
      options.userId,
      options.courseId,
      nowIso,
    );

    const result = options.mutate(state, nowIso);
    state.updatedAt = nowIso;

    transaction.set(progressRef, serializeProgressState(state));

    return result;
  });
}

function normalizeBatchAttempts(
  attempts: ITrackExerciseAttemptBatchPayload["attempts"],
  fallbackIso: string,
): NormalizedBatchAttemptItem[] {
  if (attempts.length < 1 || attempts.length > 100) {
    throw new Error("Attempts must include between 1 and 100 items.");
  }

  const normalized: NormalizedBatchAttemptItem[] = [];

  for (const item of attempts) {
    const exerciseId = requireNonEmptyString(item.exercise, "Exercise");
    const section = requireNonEmptyString(item.section, "Section");
    const attemptsDelta = requireBoundedInteger(
      item.attempts,
      "Attempts",
      1,
      50,
    );
    const correctAttempts = Math.min(
      attemptsDelta,
      requireBoundedInteger(item.correctAttempts, "Correct attempts", 0, 50),
    );

    normalized.push({
      exerciseId,
      section,
      attempts: attemptsDelta,
      correctAttempts,
      lastResult: Boolean(item.lastResult),
      lastSubmittedAt: normalizeTimestamp(item.lastSubmittedAt, fallbackIso),
    });
  }

  return normalized;
}

export async function fetchFirestoreCourseProgressSummary(
  courseId: string,
  userId: string,
): Promise<IProgressCourseSummary | null> {
  const normalizedUserId = normalizeString(userId);
  const normalizedCourseId = normalizeString(courseId);

  ensureProgressScope(normalizedUserId, normalizedCourseId);

  const state = await readProgressState(normalizedUserId, normalizedCourseId);
  return state ? toCourseSummary(state) : null;
}

export async function fetchFirestoreLessonProgressDetail(
  courseId: string,
  lessonId: string,
  userId: string,
): Promise<IProgressLessonDetail | null> {
  const normalizedUserId = normalizeString(userId);
  const normalizedCourseId = normalizeString(courseId);
  const normalizedLessonId = requireNonEmptyString(lessonId, "Lesson");

  ensureProgressScope(normalizedUserId, normalizedCourseId);

  const state = await readProgressState(normalizedUserId, normalizedCourseId);
  if (!state) {
    return null;
  }

  const lesson =
    state.lessons[normalizedLessonId] ??
    createEmptyLessonState(state.updatedAt);

  return toLessonDetail(state.course, normalizedLessonId, lesson);
}

export async function trackFirestoreLessonTabProgress(
  payload: ITrackLessonTabProgressPayload,
  userId: string,
): Promise<IProgressCourseSummary> {
  const normalizedUserId = normalizeString(userId);
  const courseId = requireNonEmptyString(payload.course, "Course");
  const lessonId = requireNonEmptyString(payload.lesson, "Lesson");
  const tab = requireNonEmptyString(payload.tab, "Tab");
  const completed = payload.completed ?? true;

  ensureProgressScope(normalizedUserId, courseId);

  return mutateProgressState({
    userId: normalizedUserId,
    courseId,
    mutate: (state, nowIso) => {
      const lesson = ensureLessonState(state.lessons, lessonId, nowIso);
      const bit = tabToBit(tab);

      if (bit > 0) {
        lesson.tabMask = completed
          ? lesson.tabMask | bit
          : lesson.tabMask & ~bit;
      }

      lesson.updatedAt = nowIso;
      state.lastVisitedLesson = lessonId;
      state.updatedAt = nowIso;

      return toCourseSummary(state);
    },
  });
}

export async function trackFirestoreExerciseAttemptBatchProgress(
  payload: ITrackExerciseAttemptBatchPayload,
  userId: string,
): Promise<IProgressLessonDetail> {
  const normalizedUserId = normalizeString(userId);
  const courseId = requireNonEmptyString(payload.course, "Course");
  const lessonId = requireNonEmptyString(payload.lesson, "Lesson");

  ensureProgressScope(normalizedUserId, courseId);

  return mutateProgressState({
    userId: normalizedUserId,
    courseId,
    mutate: (state, nowIso) => {
      const lesson = ensureLessonState(state.lessons, lessonId, nowIso);
      const normalizedAttempts = normalizeBatchAttempts(
        payload.attempts,
        nowIso,
      );

      for (const attempt of normalizedAttempts) {
        const existing = lesson.exercises[attempt.exerciseId];

        if (existing) {
          existing.attempts += attempt.attempts;
          existing.correctAttempts += attempt.correctAttempts;
          existing.lastResult = attempt.lastResult;
          existing.lastSubmittedAt = attempt.lastSubmittedAt;
          existing.section = attempt.section;
        } else {
          lesson.exercises[attempt.exerciseId] = {
            section: attempt.section,
            attempts: attempt.attempts,
            correctAttempts: attempt.correctAttempts,
            lastResult: attempt.lastResult,
            lastSubmittedAt: attempt.lastSubmittedAt,
          };
        }
      }

      lesson.updatedAt = nowIso;
      state.lastVisitedLesson = lessonId;
      state.updatedAt = nowIso;

      return toLessonDetail(state.course, lessonId, lesson);
    },
  });
}

export async function markFirestoreLessonCompleteProgress(
  payload: IMarkLessonCompletePayload,
  userId: string,
): Promise<IProgressLessonDetail> {
  const normalizedUserId = normalizeString(userId);
  const courseId = requireNonEmptyString(payload.course, "Course");
  const lessonId = requireNonEmptyString(payload.lesson, "Lesson");
  const completed = payload.completed ?? true;

  ensureProgressScope(normalizedUserId, courseId);

  return mutateProgressState({
    userId: normalizedUserId,
    courseId,
    mutate: (state, nowIso) => {
      const lesson = ensureLessonState(state.lessons, lessonId, nowIso);

      if (completed) {
        lesson.markedCompleteAt = nowIso;
      } else {
        delete lesson.markedCompleteAt;
      }

      lesson.updatedAt = nowIso;
      state.lastVisitedLesson = lessonId;
      state.updatedAt = nowIso;

      return toLessonDetail(state.course, lessonId, lesson);
    },
  });
}
