import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import dotenv from "dotenv";
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type ServiceAccount,
} from "firebase-admin/app";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");
const workspaceRoot = path.resolve(__dirname, "..", "..", "..");

dotenv.config({ path: path.resolve(backendRoot, ".env") });

type CliOptions = {
  execute: boolean;
  verbose: boolean;
  limit?: number;
  courseId?: string;
  lessonId?: string;
  projectId?: string;
  serviceAccountPath?: string;
};

type PassageFields = {
  passageZh?: string;
  passageEn?: string;
  passagePinyin?: string;
};

type NormalizedSubQuestion = {
  order: number;
  zh: string;
  en: string;
  options: unknown[];
  answer: string;
  questionPinyin?: string;
};

type NormalizedPassage = {
  order: number;
  passageZh: string;
  passageEn: string;
  passagePinyin?: string;
  questions: NormalizedSubQuestion[];
};

function printUsage(): void {
  console.log(`
Migrate choose-right-answers exercises from legacy flat question shape
into grouped passage -> questions shape in Firestore.

Usage:
  npm -w @repo/backend run firestore:migrate:choose-right-answers-grouped -- [options]

Options:
  --execute                   Apply writes. Without this flag, script runs as dry-run.
  --limit <number>            Limit number of filtered docs to process.
  --course-id <id>            Optional filter by course id.
  --lesson-id <id>            Optional filter by lesson id.
  --project-id <id>           Firebase project id override.
  --service-account <path>    Service account JSON path override.
  --verbose                   Print each changed doc id.
  --help                      Show help.

Environment fallbacks:
  FIREBASE_PROJECT_ID
  FIREBASE_SERVICE_ACCOUNT_PATH
`);
}

function requireValue(argv: string[], index: number, flag: string): string {
  const value = argv[index + 1];
  if (!value || value.startsWith("--")) {
    throw new Error(`Missing value for ${flag}`);
  }

  return value;
}

function toPositiveInteger(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return undefined;
  }

  return Math.trunc(parsed);
}

function parseCliOptions(argv: string[]): CliOptions {
  const options: CliOptions = {
    execute: false,
    verbose: false,
    projectId: process.env.FIREBASE_PROJECT_ID,
    serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
  };

  let index = 0;
  while (index < argv.length) {
    const arg = argv[index];

    switch (arg) {
      case "--execute":
        options.execute = true;
        index += 1;
        break;
      case "--verbose":
        options.verbose = true;
        index += 1;
        break;
      case "--limit":
        options.limit = toPositiveInteger(requireValue(argv, index, arg));
        index += 2;
        break;
      case "--course-id":
        options.courseId = requireValue(argv, index, arg).trim();
        index += 2;
        break;
      case "--lesson-id":
        options.lessonId = requireValue(argv, index, arg).trim();
        index += 2;
        break;
      case "--project-id":
        options.projectId = requireValue(argv, index, arg).trim();
        index += 2;
        break;
      case "--service-account":
        options.serviceAccountPath = requireValue(argv, index, arg).trim();
        index += 2;
        break;
      case "--help":
        printUsage();
        process.exit(0);
      default:
        throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return options;
}

function resolveServiceAccountPath(
  inputPath: string | undefined,
): string | null {
  const candidate = (inputPath ?? "").trim();
  if (!candidate) {
    return null;
  }

  if (path.isAbsolute(candidate) && fs.existsSync(candidate)) {
    return candidate;
  }

  const fromWorkspace = path.resolve(workspaceRoot, candidate);
  if (fs.existsSync(fromWorkspace)) {
    return fromWorkspace;
  }

  const fromBackend = path.resolve(backendRoot, candidate);
  if (fs.existsSync(fromBackend)) {
    return fromBackend;
  }

  return null;
}

function ensureFirestore(options: CliOptions) {
  if (getApps().length > 0) {
    return getFirestore(getApps()[0]);
  }

  const resolvedServiceAccountPath = resolveServiceAccountPath(
    options.serviceAccountPath,
  );

  if (resolvedServiceAccountPath) {
    const serviceAccountRaw = fs.readFileSync(
      resolvedServiceAccountPath,
      "utf8",
    );
    const serviceAccount = JSON.parse(serviceAccountRaw) as ServiceAccount;

    const app = initializeApp({
      ...(options.projectId ? { projectId: options.projectId } : {}),
      credential: cert(serviceAccount),
    });

    return getFirestore(app);
  }

  const app = initializeApp({
    ...(options.projectId ? { projectId: options.projectId } : {}),
    credential: applicationDefault(),
  });

  return getFirestore(app);
}

function toRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function toText(value: unknown): string | undefined {
  if (typeof value !== "string") {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function toPositiveOrder(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.max(1, Math.trunc(value));
  }

  if (typeof value === "string") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.max(1, Math.trunc(parsed));
    }
  }

  return Math.max(1, fallback);
}

function isDeepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function hasFlatQuestionFields(record: Record<string, unknown>): boolean {
  const hasQuestionText = Boolean(
    toText(record.zh) ||
    toText(record.question) ||
    toText(record.questionZh) ||
    toText(record.textZh),
  );

  const hasOptions = Array.isArray(record.options) && record.options.length > 0;
  const hasAnswer = Boolean(
    toText(record.answer) ||
    toText(record.correctOptionId) ||
    toText(record.correctAnswer),
  );

  return hasQuestionText || hasOptions || hasAnswer;
}

function resolvePassageFields(record: Record<string, unknown>): PassageFields {
  let passageZh = toText(
    record.passageZh ?? record.passage ?? record.contextZh,
  );
  let passageEn = toText(
    record.passageEn ?? record.passageEnglish ?? record.contextEn,
  );
  const passagePinyin = toText(
    record.passagePinyin ?? record.passageZhPinyin ?? record.contextPinyin,
  );

  if (!passageZh && passageEn) {
    passageZh = passageEn;
  }

  if (!passageEn && passageZh) {
    passageEn = passageZh;
  }

  return {
    passageZh,
    passageEn,
    passagePinyin,
  };
}

function normalizeAnswer(
  rawAnswer: string | undefined,
  options: unknown[],
): string {
  const trimmed = rawAnswer?.trim();
  if (trimmed) {
    if (/^[a-z]$/i.test(trimmed)) {
      return trimmed.toUpperCase();
    }

    const normalized = trimmed.toLowerCase();

    for (const option of options) {
      const optionRecord = toRecord(option);
      if (!optionRecord) {
        continue;
      }

      const optionOrder = toText(optionRecord.order ?? optionRecord.id);
      if (optionOrder && optionOrder.toLowerCase() === normalized) {
        return optionOrder.toUpperCase();
      }

      const optionLabels = [optionRecord.zh, optionRecord.en, optionRecord.text]
        .map((value) => toText(value))
        .filter((value): value is string => Boolean(value))
        .map((value) => value.toLowerCase());

      if (optionOrder && optionLabels.includes(normalized)) {
        return optionOrder.toUpperCase();
      }
    }

    return trimmed;
  }

  for (const option of options) {
    const optionRecord = toRecord(option);
    if (!optionRecord) {
      continue;
    }

    const optionOrder = toText(optionRecord.order ?? optionRecord.id);
    if (optionOrder) {
      return optionOrder.toUpperCase();
    }
  }

  return "A";
}

function normalizeSubQuestionFromFlat(
  record: Record<string, unknown>,
  fallbackOrder: number,
): NormalizedSubQuestion {
  const zhCandidate = toText(
    record.zh ?? record.question ?? record.questionZh ?? record.textZh,
  );
  const enCandidate = toText(
    record.en ??
      record.questionEn ??
      record.textEn ??
      record.textEnglish ??
      record.translation,
  );

  const options = toArray(record.options);
  const questionPinyin = toText(
    record.questionPinyin ?? record.pinyin ?? record.textPinyin,
  );

  const next: NormalizedSubQuestion = {
    order: toPositiveOrder(record.order, fallbackOrder),
    zh: zhCandidate ?? enCandidate ?? "",
    en: enCandidate ?? zhCandidate ?? "",
    options,
    answer: normalizeAnswer(
      toText(record.answer ?? record.correctOptionId ?? record.correctAnswer),
      options,
    ),
  };

  if (questionPinyin) {
    next.questionPinyin = questionPinyin;
  }

  return next;
}

function normalizeGroupedPassage(
  record: Record<string, unknown>,
  fallbackOrder: number,
): NormalizedPassage {
  const passageFields = resolvePassageFields(record);
  const normalizedQuestions = toArray(record.questions)
    .map((entry) => toRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null)
    .map((entry, index) => normalizeSubQuestionFromFlat(entry, index + 1));

  if (normalizedQuestions.length === 0 && hasFlatQuestionFields(record)) {
    normalizedQuestions.push(normalizeSubQuestionFromFlat(record, 1));
  }

  if (normalizedQuestions.length > 0) {
    if (!passageFields.passageZh) {
      passageFields.passageZh = normalizedQuestions[0].zh;
    }

    if (!passageFields.passageEn) {
      passageFields.passageEn = normalizedQuestions[0].en;
    }
  }

  const sortedQuestions = normalizedQuestions
    .slice()
    .sort((left, right) => left.order - right.order)
    .map((question, index) => ({
      ...question,
      order: index + 1,
    }));

  const next: NormalizedPassage = {
    order: toPositiveOrder(record.order, fallbackOrder),
    passageZh: passageFields.passageZh ?? "",
    passageEn: passageFields.passageEn ?? passageFields.passageZh ?? "",
    questions: sortedQuestions,
  };

  if (passageFields.passagePinyin) {
    next.passagePinyin = passageFields.passagePinyin;
  }

  return next;
}

function migrateQuestionsToGrouped(payload: Record<string, unknown>): {
  changed: boolean;
  nextQuestions?: NormalizedPassage[];
} {
  const sourceQuestionRecords = toArray(payload.questions)
    .map((entry) => toRecord(entry))
    .filter((entry): entry is Record<string, unknown> => entry !== null);

  const hasLegacyEntries = sourceQuestionRecords.some(
    (entry) => !Array.isArray(entry.questions),
  );
  const shouldUseTopLevelFallback =
    sourceQuestionRecords.length === 0 && hasFlatQuestionFields(payload);

  if (!hasLegacyEntries && !shouldUseTopLevelFallback) {
    return { changed: false };
  }

  const recordsToProcess =
    sourceQuestionRecords.length > 0 ? sourceQuestionRecords : [payload];

  const groupedPassages: NormalizedPassage[] = [];
  const flatPassageByKey = new Map<string, NormalizedPassage>();
  let flatFallbackCounter = 0;

  for (const record of recordsToProcess) {
    if (Array.isArray(record.questions)) {
      groupedPassages.push(
        normalizeGroupedPassage(record, groupedPassages.length + 1),
      );
      continue;
    }

    const subQuestion = normalizeSubQuestionFromFlat(record, 1);
    const passageFields = resolvePassageFields(record);

    if (!passageFields.passageZh) {
      passageFields.passageZh = subQuestion.zh;
    }

    if (!passageFields.passageEn) {
      passageFields.passageEn = subQuestion.en;
    }

    const keyBase = `${passageFields.passageZh ?? ""}\u0001${
      passageFields.passageEn ?? ""
    }\u0001${passageFields.passagePinyin ?? ""}`;
    const groupKey =
      keyBase.trim().length > 0
        ? keyBase
        : `__legacy_passage_${flatFallbackCounter++}`;

    let targetPassage = flatPassageByKey.get(groupKey);
    if (!targetPassage) {
      targetPassage = {
        order: groupedPassages.length + 1,
        passageZh: passageFields.passageZh ?? "",
        passageEn:
          passageFields.passageEn ?? passageFields.passageZh ?? subQuestion.en,
        passagePinyin: passageFields.passagePinyin,
        questions: [],
      };

      groupedPassages.push(targetPassage);
      flatPassageByKey.set(groupKey, targetPassage);
    }

    targetPassage.questions.push({
      ...subQuestion,
      order: toPositiveOrder(record.order, targetPassage.questions.length + 1),
    });
  }

  const finalizedPassages = groupedPassages.map((passage, index) => {
    const sortedQuestions = passage.questions
      .slice()
      .sort((left, right) => left.order - right.order)
      .map((question, questionIndex) => ({
        ...question,
        order: questionIndex + 1,
      }));

    const next: NormalizedPassage = {
      order: index + 1,
      passageZh: passage.passageZh,
      passageEn: passage.passageEn,
      questions: sortedQuestions,
    };

    if (passage.passagePinyin) {
      next.passagePinyin = passage.passagePinyin;
    }

    return next;
  });

  const sourceQuestions = Array.isArray(payload.questions)
    ? payload.questions
    : [];

  return {
    changed: !isDeepEqual(sourceQuestions, finalizedPassages),
    nextQuestions: finalizedPassages,
  };
}

function migrateExampleRecord(
  value: unknown,
  fallbackOrder: number,
): { changed: boolean; nextValue?: NormalizedPassage } {
  const record = toRecord(value);
  if (!record) {
    return { changed: false };
  }

  const alreadyGrouped = Array.isArray(record.questions);
  const shouldConvertFlat = !alreadyGrouped && hasFlatQuestionFields(record);

  if (!alreadyGrouped && !shouldConvertFlat) {
    return { changed: false };
  }

  const nextValue = alreadyGrouped
    ? normalizeGroupedPassage(record, fallbackOrder)
    : normalizeGroupedPassage(
        {
          ...record,
          questions: [record],
        },
        fallbackOrder,
      );

  return {
    changed: !isDeepEqual(record, nextValue),
    nextValue,
  };
}

function migrateChooseRightPayload(payload: Record<string, unknown>): {
  changed: boolean;
  updates: Record<string, unknown>;
} {
  const updates: Record<string, unknown> = {};

  const questionMigration = migrateQuestionsToGrouped(payload);
  if (questionMigration.changed && questionMigration.nextQuestions) {
    updates.questions = questionMigration.nextQuestions;
  }

  const sourceExamples = toArray(payload.examples);
  if (sourceExamples.length > 0) {
    let hasExampleChanges = false;

    const nextExamples = sourceExamples.map((entry, index) => {
      const migrated = migrateExampleRecord(entry, index + 1);
      if (migrated.changed && migrated.nextValue) {
        hasExampleChanges = true;
        return migrated.nextValue;
      }

      return entry;
    });

    if (hasExampleChanges && !isDeepEqual(sourceExamples, nextExamples)) {
      updates.examples = nextExamples;
    }
  }

  const sourceExample = payload.example;
  const exampleMigration = migrateExampleRecord(sourceExample, 0);
  if (exampleMigration.changed && exampleMigration.nextValue) {
    updates.example = exampleMigration.nextValue;
  }

  return {
    changed: Object.keys(updates).length > 0,
    updates,
  };
}

function normalizeIdFilter(value: string | undefined): string | undefined {
  const trimmed = (value ?? "").trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

async function run(): Promise<void> {
  const options = parseCliOptions(process.argv.slice(2));
  const firestore = ensureFirestore(options);

  const courseIdFilter = normalizeIdFilter(options.courseId);
  const lessonIdFilter = normalizeIdFilter(options.lessonId);

  console.log("Choose-right-answers grouped migration");
  console.log(`Mode: ${options.execute ? "EXECUTE" : "DRY RUN"}`);
  if (courseIdFilter) {
    console.log(`Course filter: ${courseIdFilter}`);
  }
  if (lessonIdFilter) {
    console.log(`Lesson filter: ${lessonIdFilter}`);
  }
  if (options.limit) {
    console.log(`Limit: ${options.limit}`);
  }

  const snapshot = await firestore
    .collection("exercises")
    .where("type", "==", "choose-right-answers")
    .get();

  const filteredDocs = snapshot.docs.filter((doc) => {
    const raw = doc.data() as Record<string, unknown>;
    if (courseIdFilter) {
      const course = toText(raw.course);
      if (course !== courseIdFilter) {
        return false;
      }
    }

    if (lessonIdFilter) {
      const lesson = toText(raw.lesson);
      if (lesson !== lessonIdFilter) {
        return false;
      }
    }

    return true;
  });

  const docsToProcess = options.limit
    ? filteredDocs.slice(0, options.limit)
    : filteredDocs;

  let scanned = 0;
  let changed = 0;
  let updated = 0;
  let failed = 0;

  for (const doc of docsToProcess) {
    scanned += 1;

    const payload = doc.data() as Record<string, unknown>;
    const migration = migrateChooseRightPayload(payload);

    if (!migration.changed) {
      continue;
    }

    changed += 1;

    if (options.verbose || !options.execute) {
      console.log(`[CHANGED] exercises/${doc.id}`);
    }

    if (!options.execute) {
      continue;
    }

    try {
      await doc.ref.update({
        ...migration.updates,
        updatedAt: FieldValue.serverTimestamp(),
      });
      updated += 1;
    } catch (error) {
      failed += 1;
      console.error(`[FAILED] exercises/${doc.id}`, error);
    }
  }

  console.log(`Scanned docs: ${scanned}`);
  console.log(`Docs needing migration: ${changed}`);

  if (options.execute) {
    console.log(`Docs updated: ${updated}`);
    console.log(`Docs failed: ${failed}`);
  } else {
    console.log("Dry run complete. Re-run with --execute to apply updates.");
  }
}

run().catch((error) => {
  console.error("Choose-right migration failed:", error);
  process.exit(1);
});
