import "reflect-metadata";
import dotenv from "dotenv";
import mongoose, { Types } from "mongoose";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CourseModel } from "../src/app/modules/course/course.model.js";
import { LessonModel } from "../src/app/modules/lesson/lesson.model.js";
import { ReadingModel } from "../src/app/modules/reading/reading.model.js";
import { TtsAudioService } from "../src/app/modules/media/tts-audio.service.js";
import type { IUploadMediaResponse } from "../src/app/modules/media/media.interface.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../.env") });

const MONGODB_URI =
  process.env.MONGODB_URI ?? "mongodb://localhost:27017/hsk-academy";
const DEFAULT_SOURCE = "admin-panel";
const DEFAULT_PURPOSE = "readings-bulk-audio";
const DEFAULT_COURSE_SLUG = "hsk4";
const DEFAULT_START_LESSON = 1;
const DEFAULT_END_LESSON = 10;

type ScriptOptions = {
  courseSlug: string;
  startLesson: number;
  endLesson: number;
  source: string;
  purpose: string;
  execute: boolean;
  clearCrossCourseCollisions: boolean;
};

type LessonSummary = {
  _id: Types.ObjectId;
  order: number;
};

type ReadingSummary = {
  _id: Types.ObjectId;
  course: Types.ObjectId;
  lesson: Types.ObjectId;
  order: number;
  titleZh: string;
  titleEn?: string;
  listeningUrl?: string;
};

type ReadingUrlSummary = {
  course: Types.ObjectId;
  listeningUrl?: string;
};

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

function getPositionalArgs(): string[] {
  return process.argv.slice(2).filter((value) => !value.startsWith("-"));
}

function parsePositiveInt(value: string | undefined, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  const rounded = Math.floor(parsed);
  return rounded > 0 ? rounded : fallback;
}

function padOrder(order: number): string {
  return String(order).padStart(2, "0");
}

function buildScopeKey(
  courseId: string,
  lessonOrder: number,
  readingOrder: number,
): string {
  return `c${courseId.toLowerCase()}-l${padOrder(lessonOrder)}-r${padOrder(readingOrder)}`;
}

function buildFileNameCandidates(
  lessonOrder: number,
  readingOrder: number,
): string[] {
  const lessonPart = padOrder(lessonOrder);
  const readingPartPadded = padOrder(readingOrder);

  return [
    `${lessonPart}-${readingPartPadded}.mp3`,
    `${lessonPart}-${readingOrder}.mp3`,
  ].filter((value, index, values) => values.indexOf(value) === index);
}

function normalizeUrl(value: string | undefined | null): string {
  return (value ?? "").trim();
}

function resolveOptions(): ScriptOptions {
  const positionalArgs = getPositionalArgs();
  const controlArgs = new Set(["execute", "clear-cross-course"]);
  const positionalValueArgs = positionalArgs.filter(
    (value) => !controlArgs.has(value.toLowerCase()),
  );

  const positionalCourseSlug = positionalValueArgs[0];
  const positionalStartLesson = positionalValueArgs[1];
  const positionalEndLesson = positionalValueArgs[2];
  const positionalSource = positionalValueArgs[3];
  const positionalPurpose = positionalValueArgs[4];
  const positionalExecute = positionalArgs.includes("execute");
  const positionalClearCrossCourse =
    positionalArgs.includes("clear-cross-course");

  const courseSlug = (
    readArg("--course") ??
    readArg("course") ??
    positionalCourseSlug ??
    process.env.REPAIR_READING_AUDIO_COURSE ??
    DEFAULT_COURSE_SLUG
  )
    .trim()
    .toLowerCase();

  const source = (
    readArg("--source") ??
    readArg("source") ??
    positionalSource ??
    process.env.REPAIR_READING_AUDIO_SOURCE ??
    DEFAULT_SOURCE
  ).trim();

  const purpose = (
    readArg("--purpose") ??
    readArg("purpose") ??
    positionalPurpose ??
    process.env.REPAIR_READING_AUDIO_PURPOSE ??
    DEFAULT_PURPOSE
  ).trim();

  const startLesson = parsePositiveInt(
    readArg("--start-lesson") ??
      readArg("start-lesson") ??
      positionalStartLesson ??
      process.env.REPAIR_READING_AUDIO_START_LESSON,
    DEFAULT_START_LESSON,
  );

  const endLesson = parsePositiveInt(
    readArg("--end-lesson") ??
      readArg("end-lesson") ??
      positionalEndLesson ??
      process.env.REPAIR_READING_AUDIO_END_LESSON,
    DEFAULT_END_LESSON,
  );

  const execute =
    hasFlag("--execute") ||
    hasFlag("execute") ||
    positionalExecute ||
    process.env.REPAIR_READING_AUDIO_EXECUTE === "1";

  const clearCrossCourseCollisions =
    hasFlag("--clear-cross-course") ||
    hasFlag("clear-cross-course") ||
    positionalClearCrossCourse ||
    process.env.REPAIR_READING_AUDIO_CLEAR_CROSS_COURSE === "1";

  return {
    courseSlug,
    startLesson: Math.min(startLesson, endLesson),
    endLesson: Math.max(startLesson, endLesson),
    source,
    purpose,
    execute,
    clearCrossCourseCollisions,
  };
}

async function findScopedUploadedAudio(params: {
  ttsAudioService: TtsAudioService;
  source: string;
  purpose: string;
  scopeKey: string;
  lessonOrder: number;
  readingOrder: number;
}): Promise<{
  matchedFileName: string | null;
  audio: IUploadMediaResponse | null;
}> {
  const fileNameCandidates = buildFileNameCandidates(
    params.lessonOrder,
    params.readingOrder,
  );

  for (const fileName of fileNameCandidates) {
    const found = await params.ttsAudioService.findUploadedAudioByFileName({
      originalFileName: fileName,
      source: params.source,
      purpose: params.purpose,
      scopeKey: params.scopeKey,
    });

    if (found?.url) {
      return {
        matchedFileName: fileName,
        audio: found,
      };
    }
  }

  return {
    matchedFileName: null,
    audio: null,
  };
}

async function run(): Promise<void> {
  const options = resolveOptions();

  console.log("Reading audio scoped assignment repair");
  console.log(`Mode: ${options.execute ? "EXECUTE" : "DRY RUN"}`);
  console.log(`Course: ${options.courseSlug}`);
  console.log(`Lesson range: ${options.startLesson}-${options.endLesson}`);
  console.log(`Upload source/purpose: ${options.source} / ${options.purpose}`);
  console.log(
    `Clear cross-course collisions without scoped asset: ${
      options.clearCrossCourseCollisions ? "yes" : "no"
    }`,
  );

  await mongoose.connect(MONGODB_URI);

  const course = await CourseModel.findOne({ slug: options.courseSlug })
    .select("_id slug name")
    .lean()
    .exec();

  if (!course?._id) {
    throw new Error(`Course not found for slug: ${options.courseSlug}`);
  }

  const courseId = String(course._id);

  const lessons = (await LessonModel.find({
    course: course._id,
    order: { $gte: options.startLesson, $lte: options.endLesson },
  })
    .select("_id order")
    .sort({ order: 1 })
    .lean()
    .exec()) as LessonSummary[];

  if (lessons.length === 0) {
    console.log("No lessons found in selected range.");
    return;
  }

  const lessonOrderById = new Map(
    lessons.map((lesson) => [String(lesson._id), lesson.order]),
  );
  const lessonIds = lessons.map((lesson) => lesson._id);

  const targetReadings = (await ReadingModel.find({
    course: course._id,
    lesson: { $in: lessonIds },
  })
    .select("_id course lesson order titleZh titleEn listeningUrl")
    .sort({ lesson: 1, order: 1 })
    .lean()
    .exec()) as ReadingSummary[];

  if (targetReadings.length === 0) {
    console.log("No readings found in selected course/lesson range.");
    return;
  }

  const readingUrls = (await ReadingModel.find({
    listeningUrl: { $exists: true, $ne: "" },
  })
    .select("course listeningUrl")
    .lean()
    .exec()) as ReadingUrlSummary[];

  const urlCourseIds = new Map<string, Set<string>>();

  for (const item of readingUrls) {
    const listeningUrl = normalizeUrl(item.listeningUrl);
    if (!listeningUrl) {
      continue;
    }

    const seenCourseIds = urlCourseIds.get(listeningUrl) ?? new Set<string>();
    seenCourseIds.add(String(item.course));
    urlCourseIds.set(listeningUrl, seenCourseIds);
  }

  const ttsAudioService = new TtsAudioService();

  let cloudinaryLookupAvailable = true;
  let matchedScopedAudio = 0;
  let updatedAssignments = 0;
  let unchangedAssignments = 0;
  let missingScopedAudio = 0;
  let detectedCrossCourseCollisions = 0;
  let clearedAssignments = 0;

  for (const reading of targetReadings) {
    const lessonOrder = lessonOrderById.get(String(reading.lesson));
    if (!lessonOrder) {
      continue;
    }

    const readingOrder = reading.order;
    const scopeKey = buildScopeKey(courseId, lessonOrder, readingOrder);
    const currentUrl = normalizeUrl(reading.listeningUrl);

    const linkedCourseIds = currentUrl
      ? urlCourseIds.get(currentUrl)
      : undefined;
    const hasCrossCourseCollision =
      Boolean(currentUrl) &&
      Boolean(linkedCourseIds) &&
      [...(linkedCourseIds ?? [])].some(
        (linkedCourseId) => linkedCourseId !== courseId,
      );

    if (hasCrossCourseCollision) {
      detectedCrossCourseCollisions += 1;
    }

    let scopedAudioMatch: IUploadMediaResponse | null = null;
    let matchedFileName: string | null = null;

    if (cloudinaryLookupAvailable) {
      try {
        const lookupResult = await findScopedUploadedAudio({
          ttsAudioService,
          source: options.source,
          purpose: options.purpose,
          scopeKey,
          lessonOrder,
          readingOrder,
        });

        scopedAudioMatch = lookupResult.audio;
        matchedFileName = lookupResult.matchedFileName;
      } catch (error) {
        cloudinaryLookupAvailable = false;
        const message =
          error instanceof Error
            ? error.message
            : "Unknown Cloudinary lookup error";

        console.warn(
          `Cloudinary lookup disabled for the remaining run: ${message}`,
        );
      }
    }

    if (scopedAudioMatch?.url) {
      matchedScopedAudio += 1;

      const nextUrl = scopedAudioMatch.url.trim();
      const readingLabel = reading.titleEn || reading.titleZh;
      const descriptor = `L${lessonOrder} #${readingOrder} (${readingLabel})`;

      if (nextUrl === currentUrl) {
        unchangedAssignments += 1;
        console.log(
          `[UNCHANGED] ${descriptor} already points to scoped audio.`,
        );
        continue;
      }

      updatedAssignments += 1;
      console.log(
        `[UPDATE] ${descriptor} -> ${matchedFileName ?? "matched-scoped-audio"}`,
      );

      if (options.execute) {
        await ReadingModel.updateOne(
          { _id: reading._id },
          {
            $set: {
              listeningUrl: nextUrl,
              listeningAudioMeta: {
                sourceFileName: matchedFileName ?? undefined,
                source: options.source,
                purpose: options.purpose,
                uploadScopeKey: scopeKey,
                courseId,
                lessonOrder,
                readingOrder,
                cloudinaryPublicId: scopedAudioMatch.publicId,
                assignedAt: new Date(),
              },
            },
          },
        ).exec();
      }

      continue;
    }

    missingScopedAudio += 1;

    if (hasCrossCourseCollision && options.clearCrossCourseCollisions) {
      clearedAssignments += 1;
      const readingLabel = reading.titleEn || reading.titleZh;
      console.log(
        `[CLEAR] L${lessonOrder} #${readingOrder} (${readingLabel}) has cross-course URL collision and no scoped audio match.`,
      );

      if (options.execute) {
        await ReadingModel.updateOne(
          { _id: reading._id },
          {
            $unset: {
              listeningUrl: "",
              listeningAudioMeta: "",
            },
          },
        ).exec();
      }

      continue;
    }

    const readingLabel = reading.titleEn || reading.titleZh;
    console.log(
      `[MISSING] L${lessonOrder} #${readingOrder} (${readingLabel}) has no scoped Cloudinary audio match.`,
    );
  }

  console.log("\nRepair summary");
  console.log(`Target readings: ${targetReadings.length}`);
  console.log(`Scoped matches found: ${matchedScopedAudio}`);
  console.log(`Assignments updated: ${updatedAssignments}`);
  console.log(`Already correct: ${unchangedAssignments}`);
  console.log(`Scoped audio missing: ${missingScopedAudio}`);
  console.log(
    `Cross-course collisions detected: ${detectedCrossCourseCollisions}`,
  );
  console.log(`Assignments cleared: ${clearedAssignments}`);

  if (!options.execute) {
    console.log("\nDry-run only. Re-run with --execute to apply updates.");
  }
}

run()
  .catch((error) => {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error(`Repair failed: ${message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
