import "reflect-metadata";
import mongoose, { Types } from "mongoose";
import { connectDB } from "../src/lib/db.js";
import { CourseModel } from "../src/app/modules/course/course.model.js";
import { ExerciseModel } from "../src/app/modules/exercise/exercise.model.js";
import { LessonModel } from "../src/app/modules/lesson/lesson.model.js";
import { normalizeExercisePayloadPinyin } from "../src/app/modules/exercise/exercise.pinyin.js";

const DEFAULT_COURSE_SLUG = "hsk3";
const DEFAULT_LEVEL = 3;

type ScriptOptions = {
  courseSlug: string;
  level: number;
  execute: boolean;
  limit?: number;
  startLesson?: number;
  endLesson?: number;
};

type CourseSummary = {
  _id: Types.ObjectId;
  slug: string;
  level: number;
};

type ExerciseSummary = {
  _id: Types.ObjectId;
  type?: string;
  lesson?: Types.ObjectId;
  options?: unknown;
  questions?: unknown;
  example?: unknown;
  examples?: unknown;
};

type LessonSummary = {
  _id: Types.ObjectId;
  order: number;
};

function hasOwn(payload: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(payload, key);
}

function readArg(flag: string): string | undefined {
  const directIndex = process.argv.findIndex((value) => value === flag);
  if (directIndex >= 0) {
    const nextValue = process.argv[directIndex + 1];
    return nextValue && !nextValue.startsWith("--") ? nextValue : undefined;
  }

  const inline = process.argv.find((value) => value.startsWith(`${flag}=`));
  if (!inline) {
    return undefined;
  }

  const [, value] = inline.split("=", 2);
  return value;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag) || process.argv.includes(`--${flag}`);
}

function parsePositiveNumber(
  value: string | undefined,
  fallback: number,
): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }

  return Math.trunc(parsed);
}

function resolveOptions(): ScriptOptions {
  const courseSlug = (
    readArg("--course") ??
    readArg("course") ??
    process.env.HSK_EXERCISE_PINYIN_COURSE ??
    DEFAULT_COURSE_SLUG
  )
    .trim()
    .toLowerCase();

  const level = parsePositiveNumber(
    readArg("--level") ??
      readArg("level") ??
      process.env.HSK_EXERCISE_PINYIN_LEVEL,
    DEFAULT_LEVEL,
  );

  const limitValue =
    readArg("--limit") ??
    readArg("limit") ??
    process.env.HSK_EXERCISE_PINYIN_LIMIT;
  const parsedLimit = parsePositiveNumber(limitValue, 0);

  const execute =
    hasFlag("--execute") ||
    hasFlag("execute") ||
    process.env.HSK_EXERCISE_PINYIN_EXECUTE === "1";

  const startLessonValue =
    readArg("--start-lesson") ??
    readArg("start-lesson") ??
    process.env.HSK_EXERCISE_PINYIN_START_LESSON;
  const endLessonValue =
    readArg("--end-lesson") ??
    readArg("end-lesson") ??
    process.env.HSK_EXERCISE_PINYIN_END_LESSON;

  const parsedStartLesson = parsePositiveNumber(startLessonValue, 0);
  const parsedEndLesson = parsePositiveNumber(endLessonValue, 0);

  const hasStartLesson = parsedStartLesson > 0;
  const hasEndLesson = parsedEndLesson > 0;

  const resolvedStartLesson = hasStartLesson
    ? hasEndLesson
      ? Math.min(parsedStartLesson, parsedEndLesson)
      : parsedStartLesson
    : undefined;
  const resolvedEndLesson = hasEndLesson
    ? hasStartLesson
      ? Math.max(parsedStartLesson, parsedEndLesson)
      : parsedEndLesson
    : undefined;

  return {
    courseSlug,
    level,
    execute,
    limit: parsedLimit > 0 ? parsedLimit : undefined,
    startLesson: resolvedStartLesson,
    endLesson: resolvedEndLesson,
  };
}

function toSetPayload(payload: Record<string, unknown>) {
  const setPayload: Record<string, unknown> = {};
  const keys = ["options", "questions", "example", "examples"] as const;

  for (const key of keys) {
    if (hasOwn(payload, key)) {
      setPayload[key] = payload[key];
    }
  }

  return setPayload;
}

async function findTargetCourses(options: ScriptOptions) {
  const bySlug = (await CourseModel.find({
    slug: options.courseSlug,
  })
    .select("_id slug level")
    .lean()
    .exec()) as CourseSummary[];

  if (bySlug.length > 0) {
    return bySlug;
  }

  return (await CourseModel.find({ level: options.level })
    .select("_id slug level")
    .sort({ slug: 1 })
    .lean()
    .exec()) as CourseSummary[];
}

async function run(): Promise<void> {
  const options = resolveOptions();

  console.log("HSK exercise pinyin backfill");
  console.log(`Mode: ${options.execute ? "EXECUTE" : "DRY RUN"}`);
  console.log(`Course slug: ${options.courseSlug}`);
  console.log(`Level fallback: ${options.level}`);
  if (options.startLesson || options.endLesson) {
    console.log(
      `Lesson range: ${options.startLesson ?? "*"}-${options.endLesson ?? "*"}`,
    );
  }
  if (options.limit) {
    console.log(`Limit: ${options.limit}`);
  }

  await connectDB();

  const targetCourses = await findTargetCourses(options);
  if (targetCourses.length === 0) {
    throw new Error(
      `No target courses found for slug '${options.courseSlug}' or level '${options.level}'.`,
    );
  }

  console.log(
    `Target courses: ${targetCourses
      .map((course) => `${course.slug}(L${course.level})`)
      .join(", ")}`,
  );

  const courseIds = targetCourses.map((course) => course._id);

  let lessonFilter: Record<string, unknown> | undefined;
  if (options.startLesson || options.endLesson) {
    const lessonOrderFilter: Record<string, number> = {};
    if (options.startLesson) {
      lessonOrderFilter.$gte = options.startLesson;
    }
    if (options.endLesson) {
      lessonOrderFilter.$lte = options.endLesson;
    }

    const lessonsInRange = (await LessonModel.find({
      course: { $in: courseIds },
      order: lessonOrderFilter,
    })
      .select("_id order")
      .sort({ order: 1 })
      .lean()
      .exec()) as LessonSummary[];

    if (lessonsInRange.length === 0) {
      console.log("No lessons found in selected lesson range.");
      return;
    }

    const lessonOrders = lessonsInRange.map((lesson) => lesson.order);
    console.log(
      `Target lessons: ${lessonOrders.join(", ")} (${lessonsInRange.length} total)`,
    );

    lessonFilter = { $in: lessonsInRange.map((lesson) => lesson._id) };
  }

  const exerciseQuery = ExerciseModel.find({
    course: { $in: courseIds },
    ...(lessonFilter ? { lesson: lessonFilter } : {}),
  })
    .select("_id type options questions example examples")
    .sort({ _id: 1 });

  if (options.limit) {
    exerciseQuery.limit(options.limit);
  }

  const exercises = (await exerciseQuery.lean().exec()) as ExerciseSummary[];

  if (exercises.length === 0) {
    console.log("No exercises found for selected courses.");
    return;
  }

  let scanned = 0;
  let changed = 0;
  let updated = 0;

  for (const exercise of exercises) {
    scanned += 1;

    const type = typeof exercise.type === "string" ? exercise.type : "";
    if (!type) {
      continue;
    }

    const payload: Record<string, unknown> = {};
    if (hasOwn(exercise as Record<string, unknown>, "options")) {
      payload.options = exercise.options;
    }
    if (hasOwn(exercise as Record<string, unknown>, "questions")) {
      payload.questions = exercise.questions;
    }
    if (hasOwn(exercise as Record<string, unknown>, "example")) {
      payload.example = exercise.example;
    }
    if (hasOwn(exercise as Record<string, unknown>, "examples")) {
      payload.examples = exercise.examples;
    }

    const hasChanges = normalizeExercisePayloadPinyin(payload, type);
    if (!hasChanges) {
      continue;
    }

    changed += 1;

    if (!options.execute) {
      continue;
    }

    const setPayload = toSetPayload(payload);
    if (Object.keys(setPayload).length === 0) {
      continue;
    }

    const result = await ExerciseModel.collection.updateOne(
      { _id: exercise._id },
      { $set: setPayload },
    );

    if ((result.modifiedCount ?? 0) > 0) {
      updated += 1;
    }
  }

  console.log(`Scanned exercises: ${scanned}`);
  console.log(`Exercises needing pinyin backfill: ${changed}`);
  console.log(
    options.execute
      ? `Exercises updated: ${updated}`
      : "Dry run complete. Re-run with --execute to apply updates.",
  );
}

run()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[error] ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
