import type {
  IAdminExercise,
  IGrammar,
  IImportPayload,
  IImportResult,
  IReading,
  ImportContentType,
  IVocabulary,
} from "@repo/types";
import { fetchAdminCoursesData } from "@/features/courses/services/admin-course-data.service";
import {
  createAdminExerciseData,
  fetchAdminExerciseData,
  updateAdminExerciseData,
} from "@/features/exercises/services/admin-exercise-data.service";
import {
  createAdminGrammarData,
  fetchAdminGrammarData,
  updateAdminGrammarData,
} from "@/features/grammar/services/admin-grammar-data.service";
import { fetchAdminLessonsData } from "@/features/lessons/services/admin-lesson-data.service";
import {
  createAdminReadingData,
  fetchAdminReadingData,
  updateAdminReadingData,
} from "@/features/readings/services/admin-reading-data.service";
import {
  createAdminVocabularyData,
  fetchAdminVocabularyData,
  updateAdminVocabularyData,
} from "@/features/vocabulary/services/admin-vocabulary-data.service";
import { firebaseAuth } from "@/lib/firebase/client";

export type AdminLessonContentExportData = {
  schemaVersion: number;
  courseSlug: string;
  lessonOrder: number;
  contentType: ImportContentType;
  items: unknown[];
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeInteger(value: unknown): number | null {
  const numeric =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numeric) || !Number.isInteger(numeric)) {
    return null;
  }

  return numeric;
}

function toLower(value: string): string {
  return value.trim().toLowerCase();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function toObjectId(value: unknown): string | null {
  const normalized = normalizeString(value);
  return normalized.length > 0 ? normalized : null;
}

function sortByOrder<T extends { order?: number }>(items: T[]): T[] {
  return [...items].sort((left, right) => {
    const leftOrder = Number.isFinite(left.order) ? Number(left.order) : 0;
    const rightOrder = Number.isFinite(right.order) ? Number(right.order) : 0;
    return leftOrder - rightOrder;
  });
}

async function ensureFirebaseAdminAccess(): Promise<void> {
  const user = firebaseAuth.currentUser;
  if (!user) {
    throw new Error(
      "Firebase admin session is missing. Sign in again with Firebase-enabled admin access.",
    );
  }

  const token = await user.getIdTokenResult();
  const role = normalizeString(token.claims.role).toLowerCase();
  const isAdmin = role === "admin" || token.claims.admin === true;

  if (!isAdmin) {
    throw new Error(
      "Firebase account is missing admin claim. Assign role=admin (or admin=true) custom claim.",
    );
  }
}

type LessonContext = {
  courseId: string;
  lessonId: string;
  courseSlug: string;
  lessonOrder: number;
};

async function resolveLessonContext(
  courseSlug: string,
  lessonOrder: number,
): Promise<LessonContext> {
  const normalizedCourseSlug = toLower(courseSlug);
  const normalizedLessonOrder = normalizeInteger(lessonOrder);

  if (
    !normalizedCourseSlug ||
    normalizedLessonOrder === null ||
    normalizedLessonOrder < 1
  ) {
    throw new Error(
      "courseSlug and lessonOrder are required to resolve lesson content context.",
    );
  }

  const courses = await fetchAdminCoursesData();
  const course = courses.find(
    (item) => toLower(item.slug) === normalizedCourseSlug,
  );

  if (!course) {
    throw new Error(`Course not found for slug \"${normalizedCourseSlug}\".`);
  }

  const lessons = await fetchAdminLessonsData({
    course: course._id,
    limit: 3000,
  });
  const lesson = lessons.find((item) => item.order === normalizedLessonOrder);

  if (!lesson) {
    throw new Error(
      `Lesson not found for course \"${course.slug}\" with order ${normalizedLessonOrder}.`,
    );
  }

  return {
    courseId: course._id,
    lessonId: lesson._id,
    courseSlug: course.slug,
    lessonOrder: lesson.order,
  };
}

async function listLessonContent(
  contentType: ImportContentType,
  lessonId: string,
): Promise<Array<IVocabulary | IReading | IGrammar | IAdminExercise>> {
  if (contentType === "vocabulary") {
    return fetchAdminVocabularyData({ lesson: lessonId, limit: 3000 });
  }

  if (contentType === "reading") {
    return fetchAdminReadingData({ lesson: lessonId, limit: 3000 });
  }

  if (contentType === "grammar") {
    return fetchAdminGrammarData({ lesson: lessonId, limit: 3000 });
  }

  return fetchAdminExerciseData({ lesson: lessonId, limit: 3000 });
}

type ExistingIndex = {
  byId: Map<string, string>;
  byOrder: Map<number, string>;
};

function buildExistingIndex(
  items: Array<IVocabulary | IReading | IGrammar | IAdminExercise>,
): ExistingIndex {
  const byId = new Map<string, string>();
  const byOrder = new Map<number, string>();

  for (const item of items) {
    const id = toObjectId(item._id);
    if (!id) {
      continue;
    }

    byId.set(id, id);

    if (Number.isFinite(item.order) && !byOrder.has(Number(item.order))) {
      byOrder.set(Number(item.order), id);
    }
  }

  return { byId, byOrder };
}

async function upsertLessonContentItem(
  contentType: ImportContentType,
  context: LessonContext,
  item: Record<string, unknown>,
  existingId: string | null,
): Promise<{ id: string; mode: "inserted" | "updated" }> {
  if (contentType === "vocabulary") {
    const payload: Partial<IVocabulary> = {
      ...(item as Partial<IVocabulary>),
      course: context.courseId,
      lesson: context.lessonId,
    };

    if (existingId) {
      const updated = await updateAdminVocabularyData(existingId, payload);
      return { id: updated._id, mode: "updated" };
    }

    const created = await createAdminVocabularyData(payload);
    return { id: created._id, mode: "inserted" };
  }

  if (contentType === "reading") {
    const payload: Partial<IReading> = {
      ...(item as Partial<IReading>),
      course: context.courseId,
      lesson: context.lessonId,
    };

    if (existingId) {
      const updated = await updateAdminReadingData(existingId, payload);
      return { id: updated._id, mode: "updated" };
    }

    const created = await createAdminReadingData(payload);
    return { id: created._id, mode: "inserted" };
  }

  if (contentType === "grammar") {
    const payload: Partial<IGrammar> = {
      ...(item as Partial<IGrammar>),
      course: context.courseId,
      lesson: context.lessonId,
    };

    if (existingId) {
      const updated = await updateAdminGrammarData(existingId, payload);
      return { id: updated._id, mode: "updated" };
    }

    const created = await createAdminGrammarData(payload);
    return { id: created._id, mode: "inserted" };
  }

  const payload: Record<string, unknown> = {
    ...item,
    course: context.courseId,
    lesson: context.lessonId,
  };

  if (existingId) {
    const updated = await updateAdminExerciseData(existingId, payload);
    return { id: updated._id, mode: "updated" };
  }

  const created = await createAdminExerciseData(payload);
  return { id: created._id, mode: "inserted" };
}

export async function importAdminLessonContentData<TItem>(
  contentType: ImportContentType,
  payload: IImportPayload<TItem>,
  _accessToken?: string,
): Promise<IImportResult> {
  await ensureFirebaseAdminAccess();

  if (payload.contentType && payload.contentType !== contentType) {
    throw new Error(
      `Content type mismatch. Expected ${contentType}, received ${payload.contentType}.`,
    );
  }

  const items = Array.isArray(payload.items) ? payload.items : [];
  if (payload.dryRun) {
    return {
      inserted: 0,
      updated: 0,
      skipped: items.length,
      errors: [],
    };
  }

  const context = await resolveLessonContext(
    payload.courseSlug,
    payload.lessonOrder,
  );
  const existingItems = await listLessonContent(contentType, context.lessonId);
  const index = buildExistingIndex(existingItems);

  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  const errors: Array<{ index: number; message: string }> = [];

  for (let itemIndex = 0; itemIndex < items.length; itemIndex += 1) {
    const rawItem = items[itemIndex];

    if (!isRecord(rawItem)) {
      skipped += 1;
      errors.push({
        index: itemIndex,
        message: "Content row must be an object.",
      });
      continue;
    }

    const incomingId = toObjectId(rawItem._id);
    const incomingOrder = normalizeInteger(rawItem.order);

    const existingIdByIncomingId = incomingId
      ? (index.byId.get(incomingId) ?? null)
      : null;
    const existingIdByOrder =
      incomingOrder !== null
        ? (index.byOrder.get(incomingOrder) ?? null)
        : null;
    const resolvedExistingId = existingIdByIncomingId ?? existingIdByOrder;

    try {
      const result = await upsertLessonContentItem(
        contentType,
        context,
        rawItem,
        resolvedExistingId,
      );

      if (result.mode === "updated") {
        updated += 1;
      } else {
        inserted += 1;
      }

      if (incomingOrder !== null) {
        index.byOrder.set(incomingOrder, result.id);
      }

      index.byId.set(result.id, result.id);
    } catch (error) {
      skipped += 1;
      errors.push({
        index: itemIndex,
        message:
          error instanceof Error
            ? error.message
            : "Failed to import content row.",
      });
    }
  }

  return {
    inserted,
    updated,
    skipped,
    errors,
  };
}

export async function exportAdminLessonContentData(
  contentType: ImportContentType,
  courseSlug: string,
  lessonOrder: number,
  _accessToken?: string,
): Promise<AdminLessonContentExportData> {
  await ensureFirebaseAdminAccess();

  const context = await resolveLessonContext(courseSlug, lessonOrder);
  const items = await listLessonContent(contentType, context.lessonId);

  return {
    schemaVersion: 1,
    courseSlug: context.courseSlug,
    lessonOrder: context.lessonOrder,
    contentType,
    items: sortByOrder(items),
  };
}
