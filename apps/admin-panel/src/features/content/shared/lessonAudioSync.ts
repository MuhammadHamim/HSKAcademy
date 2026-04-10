import type {
  ILesson,
  LessonAudioGenerationResult,
  LessonAudioGenerationScope,
} from "@repo/types";
import {
  formatLessonAudioGenerationSummary,
  toErrorMessage,
} from "@/features/content/shared/helpers";

type RunLessonAudioPayload = {
  course: string;
  lesson: string;
  forceRegenerate?: boolean;
};

type RunLessonAudioSyncParams = {
  scope: LessonAudioGenerationScope;
  courseId: string;
  lessons: ILesson[];
  selectedLesson?: ILesson;
  generateCourseAudio: boolean;
  forceRegenerateAudio: boolean;
  runLessonAudio: (
    payload: RunLessonAudioPayload,
  ) => Promise<LessonAudioGenerationResult>;
  onStatus: (message: string) => void;
  onProgress: (message: string) => void;
  courseFailureMessage: string;
};

export type RunLessonAudioSyncOutcome = {
  result: LessonAudioGenerationResult;
  targetLessons: ILesson[];
  requestFailures: string[];
};

function createLessonAudioAggregate(
  scope: LessonAudioGenerationScope,
  courseId: string,
): LessonAudioGenerationResult {
  return {
    scope,
    courseId,
    total: 0,
    generated: 0,
    reused: 0,
    deduplicated: 0,
    updated: 0,
    skipped: 0,
    failed: 0,
    failures: [],
  };
}

function mergeLessonAudioResults(
  aggregate: LessonAudioGenerationResult,
  result: LessonAudioGenerationResult,
): LessonAudioGenerationResult {
  return {
    ...aggregate,
    total: aggregate.total + result.total,
    generated: aggregate.generated + result.generated,
    reused: aggregate.reused + result.reused,
    deduplicated: aggregate.deduplicated + result.deduplicated,
    updated: aggregate.updated + result.updated,
    skipped: aggregate.skipped + result.skipped,
    failed: aggregate.failed + result.failed,
    failures: [...aggregate.failures, ...result.failures],
  };
}

function appendRequestFailures(
  aggregate: LessonAudioGenerationResult,
  requestFailures: string[],
): LessonAudioGenerationResult {
  if (requestFailures.length === 0) {
    return aggregate;
  }

  return {
    ...aggregate,
    failed: aggregate.failed + requestFailures.length,
    failures: [
      ...aggregate.failures,
      ...requestFailures.map((reason, index) => ({
        id: `lesson-request-${index + 1}`,
        reason,
      })),
    ],
  };
}

export async function runLessonAudioSync(
  params: RunLessonAudioSyncParams,
): Promise<RunLessonAudioSyncOutcome> {
  const targetLessons: ILesson[] = params.generateCourseAudio
    ? [...params.lessons].sort((left, right) => left.order - right.order)
    : params.selectedLesson
      ? [params.selectedLesson]
      : [];

  if (targetLessons.length === 0) {
    throw new Error(
      params.generateCourseAudio
        ? "No lessons found in this course. Create lessons first."
        : "Select course and lesson first.",
    );
  }

  let aggregate = createLessonAudioAggregate(params.scope, params.courseId);
  const requestFailures: string[] = [];

  for (let index = 0; index < targetLessons.length; index += 1) {
    const lesson = targetLessons[index];
    if (!lesson) {
      continue;
    }

    const lessonLabel = `L${lesson.order} ${lesson.titleEn}`;
    const inProgressMessage = params.generateCourseAudio
      ? `Processing ${lessonLabel} (${index + 1}/${targetLessons.length})`
      : `Processing ${lessonLabel}`;

    params.onStatus(inProgressMessage);
    params.onProgress(inProgressMessage);

    try {
      const lessonResult = await params.runLessonAudio({
        course: params.courseId,
        lesson: lesson._id,
        forceRegenerate: params.forceRegenerateAudio,
      });

      aggregate = mergeLessonAudioResults(aggregate, lessonResult);

      const processedMessage = params.generateCourseAudio
        ? `Processed ${index + 1}/${targetLessons.length} lesson(s) • ${formatLessonAudioGenerationSummary(aggregate)}`
        : formatLessonAudioGenerationSummary(aggregate);

      params.onStatus(processedMessage);
      params.onProgress(processedMessage);
    } catch (error) {
      const reason = toErrorMessage(error);
      const failureDetail = `${lessonLabel}: ${reason}`;
      requestFailures.push(failureDetail);

      if (!params.generateCourseAudio) {
        throw error;
      }

      const continueMessage = `Failed ${lessonLabel}; continuing remaining lessons.`;
      params.onStatus(continueMessage);
      params.onProgress(continueMessage);
    }
  }

  if (
    params.generateCourseAudio &&
    requestFailures.length === targetLessons.length
  ) {
    throw new Error(requestFailures[0] ?? params.courseFailureMessage);
  }

  return {
    result: appendRequestFailures(aggregate, requestFailures),
    targetLessons,
    requestFailures,
  };
}
