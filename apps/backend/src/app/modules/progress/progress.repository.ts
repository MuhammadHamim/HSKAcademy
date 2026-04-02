import { injectable } from "tsyringe";
import { BaseRepository } from "@/lib/core/BaseRepository.js";
import {
  IProgressDocument,
  ProgressModel,
  TRACKABLE_LESSON_TABS,
  type LessonExerciseAttempt,
  type LessonProgressEntry,
} from "./progress.model.js";
import { Types } from "mongoose";
import type {
  IProgressCourseSummary,
  IProgressLessonDetail,
  IProgressLessonExerciseStats,
  IProgressLessonSummary,
  ITrackExerciseAttemptBatchItemInput,
  ProgressTabKey,
} from "./progress.interface.js";

type SnapshotExercise = {
  exercise: string;
  section: string;
  attempts: number;
  correctAttempts: number;
  lastResult: boolean;
  lastSubmittedAt: Date;
};

type LessonSnapshot = {
  lesson: string;
  tabMask: number;
  markedCompleteAt?: Date;
  exercises: SnapshotExercise[];
  totalAttempts: number;
  totalCorrectAttempts: number;
  answeredExercises: number;
  lastAttemptAt?: Date;
  updatedAt: Date;
};

type LegacyExerciseAttempt = IProgressDocument["exerciseAttempts"][number];

type ProgressReadDocument = Pick<
  IProgressDocument,
  | "course"
  | "lastVisitedLesson"
  | "updatedAt"
  | "lessonProgress"
  | "completedTabs"
  | "exerciseAttempts"
>;

const TAB_INDEX_BY_KEY = TRACKABLE_LESSON_TABS.reduce(
  (acc, tab, index) => {
    acc[tab] = index;
    return acc;
  },
  {} as Record<ProgressTabKey, number>,
);

function normalizeTab(tab: string): ProgressTabKey | null {
  const normalized = tab.trim().toLowerCase();
  return TRACKABLE_LESSON_TABS.includes(normalized as ProgressTabKey)
    ? (normalized as ProgressTabKey)
    : null;
}

function tabToBit(tab: string): number {
  const normalized = normalizeTab(tab);
  if (!normalized) {
    return 0;
  }

  return 1 << TAB_INDEX_BY_KEY[normalized];
}

function tabsToMask(tabs: string[]): number {
  return tabs.reduce((mask, tab) => mask | tabToBit(tab), 0);
}

function maskToTabs(mask: number): ProgressTabKey[] {
  return TRACKABLE_LESSON_TABS.filter((tab) =>
    Boolean(mask & (1 << TAB_INDEX_BY_KEY[tab])),
  );
}

function toObjectId(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

function toDate(value: Date | string | undefined): Date | undefined {
  if (!value) return undefined;

  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

function clampPositiveInt(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  const normalized = Math.trunc(value);
  return normalized > 0 ? normalized : fallback;
}

function clampNonNegativeInt(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const normalized = Math.trunc(value);
  return normalized > 0 ? normalized : 0;
}

function compareDateDesc(left: string, right: string): number {
  return new Date(right).getTime() - new Date(left).getTime();
}

@injectable()
export class ProgressRepository extends BaseRepository<IProgressDocument> {
  constructor() {
    super(ProgressModel);
  }

  async findByUser(userId: string) {
    return ProgressModel.find({ user: userId })
      .sort({ updatedAt: -1 })
      .lean()
      .exec();
  }

  async findByUserAndCourse(userId: string, courseId: string) {
    return ProgressModel.findOne({ user: userId, course: courseId })
      .lean()
      .exec();
  }

  async findSummaryByUserAndCourse(
    userId: string,
    courseId: string,
  ): Promise<IProgressCourseSummary | null> {
    const progress = await this.findReadByUserAndCourse(userId, courseId);
    if (!progress) {
      return null;
    }

    const lessonSnapshots = this.buildLessonSnapshots(progress);
    const lessons = Array.from(lessonSnapshots.values())
      .map((snapshot) => this.snapshotToLessonSummary(snapshot))
      .sort((left, right) => compareDateDesc(left.updatedAt, right.updatedAt));

    return {
      course: String(progress.course),
      lastVisitedLesson: progress.lastVisitedLesson
        ? String(progress.lastVisitedLesson)
        : undefined,
      lessons,
      updatedAt: progress.updatedAt.toISOString(),
    };
  }

  async findLessonDetailByUserAndCourse(
    userId: string,
    courseId: string,
    lessonId: string,
  ): Promise<IProgressLessonDetail | null> {
    const progress = await this.findReadByUserAndCourse(userId, courseId);
    if (!progress) {
      return null;
    }

    const snapshot =
      this.buildLessonSnapshots(progress).get(lessonId) ??
      this.createEmptySnapshot(lessonId, progress.updatedAt);
    const summary = this.snapshotToLessonSummary(snapshot);

    const exercises: IProgressLessonExerciseStats[] = snapshot.exercises
      .slice()
      .sort(
        (left, right) =>
          right.lastSubmittedAt.getTime() - left.lastSubmittedAt.getTime(),
      )
      .map((exercise) => ({
        exercise: exercise.exercise,
        section: exercise.section,
        attempts: exercise.attempts,
        correctAttempts: exercise.correctAttempts,
        lastResult: exercise.lastResult,
        lastSubmittedAt: exercise.lastSubmittedAt.toISOString(),
      }));

    return {
      course: String(progress.course),
      ...summary,
      exercises,
    };
  }

  async markLessonTab(
    userId: string,
    courseId: string,
    lessonId: string,
    tab: string,
    completed: boolean,
  ) {
    const progress = await this.findOrCreateByUserAndCourse(
      userId,
      courseId,
      lessonId,
    );
    if (!progress) return null;

    const entry = this.ensureLessonProgressEntry(progress, lessonId);
    const normalizedTab = tab.trim();
    const normalizedLower = normalizedTab.toLowerCase();
    const bit = tabToBit(normalizedLower);

    if (completed) {
      if (bit > 0) {
        entry.tabMask |= bit;
      }

      const alreadyTracked = progress.completedTabs.some(
        (item) =>
          String(item.lesson) === lessonId &&
          item.tab.toLowerCase() === normalizedLower,
      );

      if (!alreadyTracked) {
        progress.completedTabs.push({
          lesson: toObjectId(lessonId),
          tab: normalizedTab,
        });
      }
    } else {
      if (bit > 0) {
        entry.tabMask &= ~bit;
      }

      progress.completedTabs = progress.completedTabs.filter(
        (item) =>
          !(
            String(item.lesson) === lessonId &&
            item.tab.toLowerCase() === normalizedLower
          ),
      );
    }

    entry.updatedAt = new Date();
    progress.lastVisitedLesson = toObjectId(lessonId);

    await progress.save();
    return progress;
  }

  async markLessonComplete(
    userId: string,
    courseId: string,
    lessonId: string,
    completed: boolean,
  ) {
    const progress = await this.findOrCreateByUserAndCourse(
      userId,
      courseId,
      lessonId,
    );
    if (!progress) return null;

    const entry = this.ensureLessonProgressEntry(progress, lessonId);
    entry.markedCompleteAt = completed ? new Date() : undefined;
    entry.updatedAt = new Date();
    progress.lastVisitedLesson = toObjectId(lessonId);

    await progress.save();
    return progress;
  }

  async markExerciseAttempt(
    userId: string,
    courseId: string,
    lessonId: string,
    exerciseId: string,
    section: string,
    correct: boolean,
  ) {
    return this.markExerciseAttemptBatch(userId, courseId, lessonId, [
      {
        exercise: exerciseId,
        section,
        attempts: 1,
        correctAttempts: correct ? 1 : 0,
        lastResult: correct,
        lastSubmittedAt: new Date().toISOString(),
      },
    ]);
  }

  async markExerciseAttemptBatch(
    userId: string,
    courseId: string,
    lessonId: string,
    attempts: ITrackExerciseAttemptBatchItemInput[],
  ) {
    if (attempts.length === 0) {
      return this.findOrCreateByUserAndCourse(userId, courseId, lessonId);
    }

    const progress = await this.findOrCreateByUserAndCourse(
      userId,
      courseId,
      lessonId,
    );
    if (!progress) return null;

    const entry = this.ensureLessonProgressEntry(progress, lessonId);
    const lessonExerciseLookup = new Map<string, LessonExerciseAttempt>(
      entry.exercises.map((exercise) => [String(exercise.exercise), exercise]),
    );
    const legacyExerciseLookup = new Map<string, LegacyExerciseAttempt>(
      progress.exerciseAttempts
        .filter((item) => String(item.lesson) === lessonId)
        .map((item) => [String(item.exercise), item]),
    );

    for (const item of attempts) {
      this.upsertLessonExercise(entry, item, lessonExerciseLookup);
      this.upsertLegacyExerciseAttempt(
        progress,
        lessonId,
        item,
        legacyExerciseLookup,
      );
    }

    this.recomputeLessonExerciseTotals(entry);
    progress.lastVisitedLesson = toObjectId(lessonId);

    await progress.save();
    return progress;
  }

  private async findOrCreateByUserAndCourse(
    userId: string,
    courseId: string,
    lessonId?: string,
  ) {
    const update: {
      $setOnInsert: { user: string; course: string };
      $set?: { lastVisitedLesson: string };
    } = {
      $setOnInsert: { user: userId, course: courseId },
    };

    if (lessonId) {
      update.$set = { lastVisitedLesson: lessonId };
    }

    return ProgressModel.findOneAndUpdate(
      { user: userId, course: courseId },
      update,
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      },
    ).exec();
  }

  private ensureLessonProgressEntry(
    progress: IProgressDocument,
    lessonId: string,
  ): LessonProgressEntry {
    const existing = progress.lessonProgress.find(
      (item) => String(item.lesson) === lessonId,
    );

    if (existing) {
      return existing;
    }

    const now = new Date();
    const legacyTabs = progress.completedTabs
      .filter((item) => String(item.lesson) === lessonId)
      .map((item) => item.tab);
    const legacyAttempts = progress.exerciseAttempts.filter(
      (item) => String(item.lesson) === lessonId,
    );

    const exercises: LessonExerciseAttempt[] = legacyAttempts.map((item) => ({
      exercise: toObjectId(String(item.exercise)),
      section: item.section,
      attempts: clampPositiveInt(item.attempts, 1),
      correctAttempts: clampNonNegativeInt(item.correctAttempts),
      lastResult: Boolean(item.lastResult),
      lastSubmittedAt: toDate(item.lastSubmittedAt) ?? now,
    }));

    const entry: LessonProgressEntry = {
      lesson: toObjectId(lessonId),
      tabMask: tabsToMask(legacyTabs),
      markedCompleteAt: undefined,
      totalAttempts: 0,
      totalCorrectAttempts: 0,
      answeredExercises: 0,
      lastAttemptAt: undefined,
      updatedAt: now,
      exercises,
    };

    this.recomputeLessonExerciseTotals(entry);
    progress.lessonProgress.push(entry);

    return progress.lessonProgress[progress.lessonProgress.length - 1];
  }

  private upsertLessonExercise(
    entry: LessonProgressEntry,
    item: ITrackExerciseAttemptBatchItemInput,
    exerciseLookup?: Map<string, LessonExerciseAttempt>,
  ) {
    const attemptsDelta = clampPositiveInt(item.attempts, 1);
    const correctDelta = Math.min(
      attemptsDelta,
      clampNonNegativeInt(item.correctAttempts),
    );
    const submittedAt = toDate(item.lastSubmittedAt) ?? new Date();

    const existing = exerciseLookup?.get(item.exercise);

    if (existing) {
      existing.attempts += attemptsDelta;
      existing.correctAttempts += correctDelta;
      existing.lastResult = item.lastResult;
      existing.lastSubmittedAt = submittedAt;
      existing.section = item.section;
      return;
    }

    const nextExercise: LessonExerciseAttempt = {
      exercise: toObjectId(item.exercise),
      section: item.section,
      attempts: attemptsDelta,
      correctAttempts: correctDelta,
      lastResult: item.lastResult,
      lastSubmittedAt: submittedAt,
    };

    entry.exercises.push(nextExercise);
    exerciseLookup?.set(item.exercise, nextExercise);
  }

  private upsertLegacyExerciseAttempt(
    progress: IProgressDocument,
    lessonId: string,
    item: ITrackExerciseAttemptBatchItemInput,
    legacyLookup?: Map<string, LegacyExerciseAttempt>,
  ) {
    const attemptsDelta = clampPositiveInt(item.attempts, 1);
    const correctDelta = Math.min(
      attemptsDelta,
      clampNonNegativeInt(item.correctAttempts),
    );
    const submittedAt = toDate(item.lastSubmittedAt) ?? new Date();

    const existing = legacyLookup?.get(item.exercise);

    if (existing) {
      existing.attempts += attemptsDelta;
      existing.correctAttempts += correctDelta;
      existing.lastResult = item.lastResult;
      existing.lastSubmittedAt = submittedAt;
      existing.section = item.section;
      return;
    }

    const nextExerciseAttempt: LegacyExerciseAttempt = {
      lesson: toObjectId(lessonId),
      exercise: toObjectId(item.exercise),
      section: item.section,
      attempts: attemptsDelta,
      correctAttempts: correctDelta,
      lastResult: item.lastResult,
      lastSubmittedAt: submittedAt,
    };

    progress.exerciseAttempts.push(nextExerciseAttempt);
    legacyLookup?.set(item.exercise, nextExerciseAttempt);
  }

  private async findReadByUserAndCourse(
    userId: string,
    courseId: string,
  ): Promise<ProgressReadDocument | null> {
    return ProgressModel.findOne({ user: userId, course: courseId })
      .select({
        course: 1,
        lastVisitedLesson: 1,
        updatedAt: 1,
        lessonProgress: 1,
        completedTabs: 1,
        exerciseAttempts: 1,
      })
      .lean<ProgressReadDocument>()
      .exec();
  }

  private recomputeLessonExerciseTotals(entry: LessonProgressEntry) {
    let totalAttempts = 0;
    let totalCorrectAttempts = 0;
    let lastAttemptAt: Date | undefined;

    for (const exercise of entry.exercises) {
      totalAttempts += clampPositiveInt(exercise.attempts, 1);
      totalCorrectAttempts += clampNonNegativeInt(exercise.correctAttempts);

      if (
        !lastAttemptAt ||
        exercise.lastSubmittedAt.getTime() > lastAttemptAt.getTime()
      ) {
        lastAttemptAt = exercise.lastSubmittedAt;
      }
    }

    entry.totalAttempts = totalAttempts;
    entry.totalCorrectAttempts = totalCorrectAttempts;
    entry.answeredExercises = entry.exercises.length;
    entry.lastAttemptAt = lastAttemptAt;
    entry.updatedAt = new Date();
  }

  private buildLessonSnapshots(progress: ProgressReadDocument) {
    const snapshots = new Map<string, LessonSnapshot>();

    for (const entry of progress.lessonProgress) {
      const lessonId = String(entry.lesson);
      snapshots.set(lessonId, this.createSnapshotFromEntry(entry));
    }

    for (const item of progress.completedTabs) {
      const lessonId = String(item.lesson);
      if (snapshots.has(lessonId)) {
        continue;
      }

      const snapshot =
        snapshots.get(lessonId) ??
        this.createEmptySnapshot(lessonId, progress.updatedAt);
      snapshot.tabMask |= tabToBit(item.tab);
      snapshots.set(lessonId, snapshot);
    }

    for (const item of progress.exerciseAttempts) {
      const lessonId = String(item.lesson);
      if (snapshots.has(lessonId)) {
        continue;
      }

      const snapshot =
        snapshots.get(lessonId) ??
        this.createEmptySnapshot(lessonId, progress.updatedAt);
      const submittedAt = toDate(item.lastSubmittedAt) ?? progress.updatedAt;

      const existing = snapshot.exercises.find(
        (exercise) => exercise.exercise === String(item.exercise),
      );

      if (existing) {
        existing.attempts = Math.max(existing.attempts, item.attempts);
        existing.correctAttempts = Math.max(
          existing.correctAttempts,
          item.correctAttempts,
        );
        existing.lastResult = item.lastResult;
        existing.section = item.section;
        existing.lastSubmittedAt = submittedAt;
      } else {
        snapshot.exercises.push({
          exercise: String(item.exercise),
          section: item.section,
          attempts: clampPositiveInt(item.attempts, 1),
          correctAttempts: clampNonNegativeInt(item.correctAttempts),
          lastResult: item.lastResult,
          lastSubmittedAt: submittedAt,
        });
      }

      snapshots.set(lessonId, snapshot);
    }

    for (const [lessonId, snapshot] of snapshots.entries()) {
      snapshots.set(lessonId, this.recomputeSnapshot(snapshot));
    }

    return snapshots;
  }

  private createSnapshotFromEntry(entry: LessonProgressEntry): LessonSnapshot {
    return {
      lesson: String(entry.lesson),
      tabMask: entry.tabMask,
      markedCompleteAt: toDate(entry.markedCompleteAt),
      exercises: entry.exercises.map((exercise) => ({
        exercise: String(exercise.exercise),
        section: exercise.section,
        attempts: clampPositiveInt(exercise.attempts, 1),
        correctAttempts: clampNonNegativeInt(exercise.correctAttempts),
        lastResult: exercise.lastResult,
        lastSubmittedAt: toDate(exercise.lastSubmittedAt) ?? new Date(),
      })),
      totalAttempts: clampNonNegativeInt(entry.totalAttempts),
      totalCorrectAttempts: clampNonNegativeInt(entry.totalCorrectAttempts),
      answeredExercises: clampNonNegativeInt(entry.answeredExercises),
      lastAttemptAt: toDate(entry.lastAttemptAt),
      updatedAt: toDate(entry.updatedAt) ?? new Date(),
    };
  }

  private createEmptySnapshot(lessonId: string, fallbackUpdatedAt: Date) {
    return {
      lesson: lessonId,
      tabMask: 0,
      markedCompleteAt: undefined,
      exercises: [],
      totalAttempts: 0,
      totalCorrectAttempts: 0,
      answeredExercises: 0,
      lastAttemptAt: undefined,
      updatedAt: fallbackUpdatedAt,
    } satisfies LessonSnapshot;
  }

  private recomputeSnapshot(snapshot: LessonSnapshot): LessonSnapshot {
    let totalAttempts = 0;
    let totalCorrectAttempts = 0;
    let lastAttemptAt = snapshot.lastAttemptAt;

    for (const exercise of snapshot.exercises) {
      totalAttempts += clampPositiveInt(exercise.attempts, 1);
      totalCorrectAttempts += clampNonNegativeInt(exercise.correctAttempts);

      if (
        !lastAttemptAt ||
        exercise.lastSubmittedAt.getTime() > lastAttemptAt.getTime()
      ) {
        lastAttemptAt = exercise.lastSubmittedAt;
      }
    }

    return {
      ...snapshot,
      totalAttempts,
      totalCorrectAttempts,
      answeredExercises: snapshot.exercises.length,
      lastAttemptAt,
    };
  }

  private snapshotToLessonSummary(
    snapshot: LessonSnapshot,
  ): IProgressLessonSummary {
    const completedTabs = maskToTabs(snapshot.tabMask);
    const completedCount = completedTabs.length;
    const totalTabs = TRACKABLE_LESSON_TABS.length;

    return {
      lesson: snapshot.lesson,
      tabMask: snapshot.tabMask,
      completedTabs,
      completedCount,
      totalTabs,
      percent: Math.round((completedCount / totalTabs) * 100),
      totalAttempts: snapshot.totalAttempts,
      totalCorrectAttempts: snapshot.totalCorrectAttempts,
      answeredExercises: snapshot.answeredExercises,
      lastAttemptAt: snapshot.lastAttemptAt?.toISOString(),
      markedCompleteAt: snapshot.markedCompleteAt?.toISOString(),
      updatedAt: snapshot.updatedAt.toISOString(),
    };
  }
}
