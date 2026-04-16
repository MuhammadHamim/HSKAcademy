import "reflect-metadata";
import mongoose from "mongoose";
import { connectDB } from "../src/lib/db.js";
import { ExerciseModel } from "../src/app/modules/exercise/exercise.model.js";

type ScriptOptions = {
  execute: boolean;
  limit?: number;
  courseId?: string;
  lessonId?: string;
};

type LeanExercise = {
  _id: mongoose.Types.ObjectId;
  questions?: unknown;
  examples?: unknown;
  example?: unknown;
};

type NormalizeResult<T> = {
  changed: boolean;
  value: T;
};

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag) || process.argv.includes(`--${flag}`);
}

function readArg(flag: string): string | undefined {
  const directIndex = process.argv.findIndex((entry) => entry === flag);
  if (directIndex >= 0) {
    const nextValue = process.argv[directIndex + 1];
    return nextValue && !nextValue.startsWith("--") ? nextValue : undefined;
  }

  const inline = process.argv.find((entry) => entry.startsWith(`${flag}=`));
  if (!inline) {
    return undefined;
  }

  const [, value] = inline.split("=", 2);
  return value;
}

function parsePositiveInteger(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return Math.trunc(parsed);
}

function resolveOptions(): ScriptOptions {
  const limit = parsePositiveInteger(readArg("--limit") ?? readArg("limit"));
  const courseId = (
    readArg("--course-id") ??
    readArg("course-id") ??
    ""
  ).trim();
  const lessonId = (
    readArg("--lesson-id") ??
    readArg("lesson-id") ??
    ""
  ).trim();

  return {
    execute: hasFlag("--execute") || hasFlag("execute"),
    limit,
    courseId: courseId || undefined,
    lessonId: lessonId || undefined,
  };
}

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toOrderLetters(value: number): string {
  let normalized = Math.max(1, Math.trunc(value));
  let result = "";

  while (normalized > 0) {
    const offset = (normalized - 1) % 26;
    result = String.fromCharCode(65 + offset) + result;
    normalized = Math.floor((normalized - 1) / 26);
  }

  return result;
}

function toPositiveOrderLike(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const normalized = Math.trunc(value);
    return normalized >= 1 ? normalized : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const parsedNumeric = Number(normalized);
  if (Number.isFinite(parsedNumeric)) {
    const resolved = Math.trunc(parsedNumeric);
    return resolved >= 1 ? resolved : null;
  }

  if (/^[A-Z]+$/.test(normalized)) {
    let resolved = 0;
    for (const char of normalized) {
      resolved = resolved * 26 + (char.charCodeAt(0) - 64);
    }
    return resolved >= 1 ? resolved : null;
  }

  return null;
}

function toOrderLabel(value: unknown, fallbackOrder: number): string {
  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    if (/^[A-Z]+$/.test(normalized)) {
      return normalized;
    }
  }

  const numeric = toPositiveOrderLike(value) ?? fallbackOrder;
  return toOrderLetters(numeric);
}

function parseOrderTokens(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry, index) => toOrderLabel(entry, index + 1))
      .filter((entry) => entry.length > 0);
  }

  if (typeof value !== "string") {
    return [];
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return [];
  }

  if (/^[A-Z]+$/.test(normalized)) {
    return Array.from(normalized);
  }

  return normalized
    .split(/[\s,\/\-|>]+/)
    .map((entry, index) => toOrderLabel(entry, index + 1))
    .filter((entry) => entry.length > 0);
}

function resolveAnswerOrder(
  entry: Record<string, unknown>,
  validOrders: string[],
) {
  const fromAnswerSequence = parseOrderTokens(entry.answerSequence);
  const fromAnswerOrder = parseOrderTokens(entry.answerOrder);
  const candidate =
    fromAnswerSequence.length > 0 ? fromAnswerSequence : fromAnswerOrder;

  if (candidate.length !== validOrders.length) {
    return validOrders;
  }

  const seen = new Set<string>();
  const isValid = candidate.every((token) => {
    if (!validOrders.includes(token)) {
      return false;
    }

    if (seen.has(token)) {
      return false;
    }

    seen.add(token);
    return true;
  });

  return isValid ? candidate : validOrders;
}

function sortOrderLabels(labels: string[]) {
  return labels.slice().sort((left, right) => {
    const leftRank = toPositiveOrderLike(left) ?? Number.MAX_SAFE_INTEGER;
    const rightRank = toPositiveOrderLike(right) ?? Number.MAX_SAFE_INTEGER;
    return leftRank - rightRank;
  });
}

function normalizeEntry(
  value: unknown,
): NormalizeResult<Record<string, unknown>> {
  const entry = toRecord(value);
  if (Object.keys(entry).length === 0) {
    return { changed: false, value: entry };
  }

  const sourceSentences = toArray(entry.sentences);
  const sourceWords = toArray(entry.words);
  const sourceParts =
    sourceSentences.length > 0 ? sourceSentences : sourceWords;

  if (sourceParts.length === 0) {
    return { changed: false, value: entry };
  }

  const normalizedSentences = sourceParts
    .map((part, index) => {
      const partRecord = toRecord(part);
      if (Object.keys(partRecord).length === 0) {
        return null;
      }

      return {
        ...partRecord,
        order: toOrderLabel(partRecord.order, index + 1),
      };
    })
    .filter(
      (part): part is Record<string, unknown> =>
        Boolean(part) && Object.keys(part).length > 0,
    );

  if (normalizedSentences.length === 0) {
    return { changed: false, value: entry };
  }

  const validOrders = sortOrderLabels(
    normalizedSentences.map((sentence) => toOrderLabel(sentence.order, 1)),
  );
  const resolvedAnswerOrder = resolveAnswerOrder(entry, validOrders);

  const nextEntry: Record<string, unknown> = {
    ...entry,
    sentences: normalizedSentences,
    answerOrder: resolvedAnswerOrder,
    answerSequence: resolvedAnswerOrder.join(""),
  };

  const changed = JSON.stringify(nextEntry) !== JSON.stringify(entry);
  return {
    changed,
    value: changed ? nextEntry : entry,
  };
}

function normalizeEntryArray(
  value: unknown,
): NormalizeResult<Record<string, unknown>[]> {
  const entries = toArray(value);
  if (entries.length === 0) {
    return { changed: false, value: [] };
  }

  let changed = false;
  const normalized = entries.map((entry) => {
    const normalizedEntry = normalizeEntry(entry);
    if (normalizedEntry.changed) {
      changed = true;
    }

    return normalizedEntry.value;
  });

  return { changed, value: normalized };
}

async function run() {
  const options = resolveOptions();

  console.log("Rearrange-sentences sequence migration");
  console.log(`Mode: ${options.execute ? "EXECUTE" : "DRY RUN"}`);
  if (options.limit) {
    console.log(`Limit: ${options.limit}`);
  }
  if (options.courseId) {
    console.log(`Course filter: ${options.courseId}`);
  }
  if (options.lessonId) {
    console.log(`Lesson filter: ${options.lessonId}`);
  }

  await connectDB();

  const where: Record<string, unknown> = {
    type: "rearrange-sentences",
  };

  if (options.courseId) {
    where.course = options.courseId;
  }

  if (options.lessonId) {
    where.lesson = options.lessonId;
  }

  const query = ExerciseModel.find(where)
    .select("_id questions examples example")
    .sort({ _id: 1 })
    .lean();

  if (options.limit) {
    query.limit(options.limit);
  }

  const exercises = (await query.exec()) as LeanExercise[];

  if (exercises.length === 0) {
    console.log("No rearrange-sentences exercises found.");
    return;
  }

  let changedDocs = 0;
  let changedQuestions = 0;
  let changedExamples = 0;

  for (const exercise of exercises) {
    const nextSet: Record<string, unknown> = {};

    const normalizedQuestions = normalizeEntryArray(exercise.questions);
    if (normalizedQuestions.changed) {
      nextSet.questions = normalizedQuestions.value;
      changedQuestions += normalizedQuestions.value.length;
    }

    const normalizedExamples = normalizeEntryArray(exercise.examples);
    if (normalizedExamples.changed) {
      nextSet.examples = normalizedExamples.value;
      changedExamples += normalizedExamples.value.length;
    }

    const normalizedExample = normalizeEntry(exercise.example);
    if (normalizedExample.changed) {
      nextSet.example = normalizedExample.value;
      changedExamples += 1;
    }

    if (Object.keys(nextSet).length === 0) {
      continue;
    }

    changedDocs += 1;

    if (options.execute) {
      await ExerciseModel.updateOne(
        { _id: exercise._id },
        { $set: nextSet },
      ).exec();
    }

    console.log(
      `${options.execute ? "updated" : "would-update"}: ${String(exercise._id)}`,
    );
  }

  console.log("Migration summary");
  console.log(`- scanned docs: ${exercises.length}`);
  console.log(`- changed docs: ${changedDocs}`);
  console.log(`- normalized question entries: ${changedQuestions}`);
  console.log(`- normalized example entries: ${changedExamples}`);
}

run()
  .catch((error) => {
    console.error("Migration failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.connection.close();
  });
