import type {
  IContentBlock,
  IExercise,
  IGrammar,
  LessonCharacter,
  IReading,
  IVocabulary,
} from "@repo/types";
import {
  Timestamp,
  collection,
  documentId,
  getDocs,
  getDocsFromCache,
  getDocsFromServer,
  orderBy,
  query,
  where,
  type DocumentData,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from "firebase/firestore";
import { firestoreDb } from "@/lib/firebase/client";

const VOCABULARY_COLLECTION = "vocabularies";
const READING_COLLECTION = "readings";
const GRAMMAR_COLLECTION = "grammar";
const EXERCISE_COLLECTION = "exercises";

const EXERCISE_TYPES = [
  "listen-choose-picture",
  "listen-decide-true-false-picture",
  "listen-decide-true-false-sentence",
  "listen-choose-options",
  "read-choose-picture",
  "read-decide-true-false-sentence",
  "read-choose-options",
  "fill-the-blanks",
  "match-sentences",
  "rearrange-words",
  "rearrange-sentences",
  "picture-to-sentence",
  "choose-right-answers",
] as const;

const EXERCISE_SECTIONS = ["Listening", "Reading", "Writing"] as const;

type FirestoreVocabulary = {
  course?: unknown;
  lesson?: unknown;
  reading?: unknown;
  titleZh?: unknown;
  pinyin?: unknown;
  titleEn?: unknown;
  partsOfSpeech?: unknown;
  audioUrl?: unknown;
  order?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type FirestoreVocabularyCharacterSource = {
  titleZh?: unknown;
  pinyin?: unknown;
};

type FirestoreContentBlock = {
  _id?: unknown;
  narrator?: unknown;
  textZh?: unknown;
  textEn?: unknown;
  textPinyin?: unknown;
  textAudio?: unknown;
  order?: unknown;
};

type FirestoreReading = {
  course?: unknown;
  lesson?: unknown;
  titleZh?: unknown;
  titleEn?: unknown;
  titlePinyin?: unknown;
  listeningUrl?: unknown;
  listeningAudioMeta?: unknown;
  order?: unknown;
  content?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type FirestoreGrammarExample = {
  textZh?: unknown;
  textEn?: unknown;
  textPinyin?: unknown;
  textAudio?: unknown;
  order?: unknown;
};

type FirestoreGrammar = {
  course?: unknown;
  lesson?: unknown;
  reading?: unknown;
  title?: unknown;
  order?: unknown;
  explanation?: unknown;
  structure?: unknown;
  examples?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

type FirestoreExercise = Record<string, unknown> & {
  course?: unknown;
  lesson?: unknown;
  type?: unknown;
  section?: unknown;
  title?: unknown;
  order?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeOptionalString(value: unknown): string | undefined {
  const normalized = normalizeString(value);
  return normalized || undefined;
}

function normalizeInteger(value: unknown): number | null {
  const numericValue =
    typeof value === "number" ? value : Number.parseFloat(String(value ?? ""));

  if (!Number.isFinite(numericValue)) {
    return null;
  }

  if (!Number.isInteger(numericValue)) {
    return null;
  }

  return numericValue;
}

function normalizeOptionalInteger(value: unknown): number | undefined {
  const parsed = normalizeInteger(value);
  return parsed === null ? undefined : parsed;
}

function normalizeOrder(value: unknown, fallback: number): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 0) {
    return fallback;
  }

  return parsed;
}

function normalizePositiveOrder(value: unknown, fallback: number): number {
  const parsed = normalizeInteger(value);
  if (parsed === null || parsed < 1) {
    return fallback;
  }

  return parsed;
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

function normalizeContentBlocks(content: unknown): IContentBlock[] {
  if (!Array.isArray(content)) {
    return [];
  }

  const blocks: IContentBlock[] = [];

  for (const rawBlock of content) {
    if (!rawBlock || typeof rawBlock !== "object") {
      continue;
    }

    const block = rawBlock as FirestoreContentBlock;
    const textZh = normalizeString(block.textZh);

    if (!textZh) {
      continue;
    }

    const textEn = normalizeString(block.textEn);
    const textPinyin = normalizeString(block.textPinyin);
    const order = normalizeOrder(block.order, blocks.length + 1);

    blocks.push({
      ...(normalizeOptionalString(block._id)
        ? {
            _id: normalizeString(block._id),
          }
        : {}),
      ...(normalizeOptionalString(block.narrator)
        ? {
            narrator: normalizeString(block.narrator),
          }
        : {}),
      textZh,
      textEn,
      textPinyin,
      ...(normalizeOptionalString(block.textAudio)
        ? {
            textAudio: normalizeString(block.textAudio),
          }
        : {}),
      order,
    });
  }

  return blocks.sort((left, right) => left.order - right.order);
}

function normalizeReadingListeningAudioMeta(
  value: unknown,
): IReading["listeningAudioMeta"] {
  if (!value || typeof value !== "object") {
    return undefined;
  }

  const meta = value as Record<string, unknown>;

  const mapped = {
    sourceFileName: normalizeOptionalString(meta.sourceFileName),
    source: normalizeOptionalString(meta.source),
    purpose: normalizeOptionalString(meta.purpose),
    uploadScopeKey: normalizeOptionalString(meta.uploadScopeKey),
    courseId: normalizeOptionalString(meta.courseId),
    lessonOrder: normalizeOptionalInteger(meta.lessonOrder),
    readingOrder: normalizeOptionalInteger(meta.readingOrder),
    cloudinaryPublicId: normalizeOptionalString(meta.cloudinaryPublicId),
    assignedAt: normalizeOptionalString(meta.assignedAt),
  };

  const hasAnyValue = Object.values(mapped).some(
    (item) => item !== undefined && item !== "",
  );

  return hasAnyValue ? mapped : undefined;
}

function normalizeGrammarExamples(value: unknown): IGrammar["examples"] {
  if (!Array.isArray(value)) {
    return [];
  }

  const examples: IGrammar["examples"] = [];

  for (const rawExample of value) {
    if (!rawExample || typeof rawExample !== "object") {
      continue;
    }

    const example = rawExample as FirestoreGrammarExample;
    const textZh = normalizeString(example.textZh);
    if (!textZh) {
      continue;
    }

    const textEn = normalizeString(example.textEn);
    const textPinyin = normalizeString(example.textPinyin);

    examples.push({
      textZh,
      textEn,
      textPinyin,
      ...(normalizeOptionalString(example.textAudio)
        ? {
            textAudio: normalizeString(example.textAudio),
          }
        : {}),
      order: normalizeOrder(example.order, examples.length + 1),
    });
  }

  return examples.sort((left, right) => left.order - right.order);
}

function normalizeExerciseType(
  value: unknown,
): (typeof EXERCISE_TYPES)[number] | null {
  const normalized = normalizeString(value);
  if (!normalized) {
    return null;
  }

  if ((EXERCISE_TYPES as readonly string[]).includes(normalized)) {
    return normalized as (typeof EXERCISE_TYPES)[number];
  }

  return null;
}

function normalizeExerciseSection(
  value: unknown,
): (typeof EXERCISE_SECTIONS)[number] | null {
  const normalized = normalizeString(value).toLowerCase();

  if (normalized === "listening") {
    return "Listening";
  }

  if (normalized === "reading") {
    return "Reading";
  }

  if (normalized === "writing") {
    return "Writing";
  }

  return null;
}

function normalizeExerciseTitle(
  value: unknown,
): { zh: string; en: string } | null {
  if (value && typeof value === "object") {
    const titleObject = value as Record<string, unknown>;
    const zh = normalizeString(titleObject.zh);
    const en = normalizeString(titleObject.en);

    if (!zh && !en) {
      return null;
    }

    return {
      zh: zh || en,
      en: en || zh,
    };
  }

  const text = normalizeString(value);
  if (!text) {
    return null;
  }

  return {
    zh: text,
    en: text,
  };
}

function mapVocabularySnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
  fallbackOrder: number,
): IVocabulary | null {
  const data = snapshot.data() as FirestoreVocabulary;
  const nowIso = new Date().toISOString();

  const id = normalizeString(snapshot.id);
  const courseId = normalizeString(data.course);
  const lessonId = normalizeString(data.lesson);
  const titleZh = normalizeString(data.titleZh);
  const pinyin = normalizeString(data.pinyin);
  const titleEn = normalizeString(data.titleEn);
  const partsOfSpeech = normalizeString(data.partsOfSpeech);

  if (!id || !courseId || !lessonId || !titleZh || !titleEn || !partsOfSpeech) {
    return null;
  }

  return {
    _id: id,
    course: courseId,
    lesson: lessonId,
    ...(normalizeOptionalString(data.reading)
      ? {
          reading: normalizeString(data.reading),
        }
      : {}),
    titleZh,
    pinyin,
    titleEn,
    partsOfSpeech,
    ...(normalizeOptionalString(data.audioUrl)
      ? {
          audioUrl: normalizeString(data.audioUrl),
        }
      : {}),
    order: normalizeOrder(data.order, fallbackOrder),
    createdAt: normalizeTimestamp(data.createdAt, nowIso),
    updatedAt: normalizeTimestamp(data.updatedAt, nowIso),
  };
}

function mapReadingSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
  fallbackOrder: number,
): IReading | null {
  const data = snapshot.data() as FirestoreReading;
  const nowIso = new Date().toISOString();
  const listeningAudioMeta = normalizeReadingListeningAudioMeta(
    data.listeningAudioMeta,
  );

  const id = normalizeString(snapshot.id);
  const courseId = normalizeString(data.course);
  const lessonId = normalizeString(data.lesson);
  const titleZh = normalizeString(data.titleZh);
  const titleEn = normalizeString(data.titleEn);
  const titlePinyin = normalizeString(data.titlePinyin);
  const content = normalizeContentBlocks(data.content);

  if (!id || !courseId || !lessonId || !titleZh) {
    return null;
  }

  return {
    _id: id,
    course: courseId,
    lesson: lessonId,
    titleZh,
    titleEn,
    titlePinyin,
    ...(normalizeOptionalString(data.listeningUrl)
      ? {
          listeningUrl: normalizeString(data.listeningUrl),
        }
      : {}),
    ...(listeningAudioMeta ? { listeningAudioMeta } : {}),
    order: normalizeOrder(data.order, fallbackOrder),
    content,
    createdAt: normalizeTimestamp(data.createdAt, nowIso),
    updatedAt: normalizeTimestamp(data.updatedAt, nowIso),
  };
}

function mapGrammarSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
  fallbackOrder: number,
): IGrammar | null {
  const data = snapshot.data() as FirestoreGrammar;
  const nowIso = new Date().toISOString();

  const id = normalizeString(snapshot.id);
  const courseId = normalizeString(data.course);
  const lessonId = normalizeString(data.lesson);
  const title = normalizeString(data.title);
  const explanation = normalizeString(data.explanation);
  const structure = normalizeString(data.structure);
  const examples = normalizeGrammarExamples(data.examples);

  if (!id || !courseId || !lessonId || !title || !explanation || !structure) {
    return null;
  }

  return {
    _id: id,
    course: courseId,
    lesson: lessonId,
    ...(normalizeOptionalString(data.reading)
      ? {
          reading: normalizeString(data.reading),
        }
      : {}),
    title,
    order: normalizeOrder(data.order, fallbackOrder),
    explanation,
    structure,
    examples,
    createdAt: normalizeTimestamp(data.createdAt, nowIso),
    updatedAt: normalizeTimestamp(data.updatedAt, nowIso),
  };
}

function mapExerciseSnapshot(
  snapshot: QueryDocumentSnapshot<DocumentData>,
  fallbackOrder: number,
): IExercise | null {
  const data = snapshot.data() as FirestoreExercise;
  const nowIso = new Date().toISOString();

  const id = normalizeString(snapshot.id);
  const courseId = normalizeString(data.course);
  const lessonId = normalizeString(data.lesson);
  const type = normalizeExerciseType(data.type);
  const section = normalizeExerciseSection(data.section);
  const title = normalizeExerciseTitle(data.title);

  if (!id || !courseId || !lessonId || !type || !section || !title) {
    return null;
  }

  return {
    ...(data as Record<string, unknown>),
    _id: id,
    course: courseId,
    lesson: lessonId,
    type,
    section,
    title,
    order: normalizePositiveOrder(data.order, fallbackOrder),
    createdAt: normalizeTimestamp(data.createdAt, nowIso),
    updatedAt: normalizeTimestamp(data.updatedAt, nowIso),
  } as IExercise;
}

function compareByOrderThenId<T extends { order: number; _id: string }>(
  left: T,
  right: T,
): number {
  if (left.order !== right.order) {
    return left.order - right.order;
  }

  return left._id.localeCompare(right._id);
}

function isIndexBuildingOrMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const firebaseError = error as { code?: unknown };
  return firebaseError.code === "failed-precondition";
}

async function getDocsCacheFirst(
  targetQuery: Query<DocumentData>,
  source: "cache-first" | "server" = "cache-first",
): Promise<QuerySnapshot<DocumentData>> {
  if (source === "server") {
    return getDocsFromServer(targetQuery);
  }
  try {
    const cachedSnapshot = await getDocsFromCache(targetQuery);
    if (cachedSnapshot.docs.length > 0) {
      // Keep cache fresh without delaying UI.
      void getDocs(targetQuery).catch(() => {
        // Ignore background refresh failures.
      });

      return cachedSnapshot;
    }
  } catch {
    // Fallback to default source if cache path is unavailable.
  }

  return getDocs(targetQuery);
}

async function getLessonOrderedSnapshot(options: {
  collectionName: string;
  lessonId: string;
  source?: "cache-first" | "server";
}) {
  try {
    return await getDocsCacheFirst(
      query(
        collection(firestoreDb, options.collectionName),
        where("lesson", "==", options.lessonId),
        orderBy("order", "asc"),
        orderBy(documentId(), "asc"),
      ),
      options.source,
    );
  } catch (error) {
    if (!isIndexBuildingOrMissingError(error)) {
      throw error;
    }

    return getDocsCacheFirst(
      query(
        collection(firestoreDb, options.collectionName),
        where("lesson", "==", options.lessonId),
      ),
      options.source,
    );
  }
}

export async function fetchLessonVocabularyByLessonId(
  lessonId: string,
  options?: { source?: "cache-first" | "server" },
): Promise<IVocabulary[]> {
  const normalizedLessonId = normalizeString(lessonId);
  if (!normalizedLessonId) {
    return [];
  }

  const snapshot = await getLessonOrderedSnapshot({
    collectionName: VOCABULARY_COLLECTION,
    lessonId: normalizedLessonId,
    source: options?.source,
  });

  const items: IVocabulary[] = [];

  for (const [index, docSnapshot] of snapshot.docs.entries()) {
    const mapped = mapVocabularySnapshot(docSnapshot, index + 1);
    if (mapped) {
      items.push(mapped);
    }
  }

  items.sort(compareByOrderThenId);

  return items;
}

export async function fetchLessonReadingsByLessonId(
  lessonId: string,
  options?: { source?: "cache-first" | "server" },
): Promise<IReading[]> {
  const normalizedLessonId = normalizeString(lessonId);
  if (!normalizedLessonId) {
    return [];
  }

  const snapshot = await getLessonOrderedSnapshot({
    collectionName: READING_COLLECTION,
    lessonId: normalizedLessonId,
    source: options?.source,
  });

  const items: IReading[] = [];

  for (const [index, docSnapshot] of snapshot.docs.entries()) {
    const mapped = mapReadingSnapshot(docSnapshot, index + 1);
    if (mapped) {
      items.push(mapped);
    }
  }

  items.sort(compareByOrderThenId);

  return items;
}

export async function fetchLessonGrammarByLessonId(
  lessonId: string,
  options?: { source?: "cache-first" | "server" },
): Promise<IGrammar[]> {
  const normalizedLessonId = normalizeString(lessonId);
  if (!normalizedLessonId) {
    return [];
  }

  const snapshot = await getLessonOrderedSnapshot({
    collectionName: GRAMMAR_COLLECTION,
    lessonId: normalizedLessonId,
    source: options?.source,
  });

  const items: IGrammar[] = [];

  for (const [index, docSnapshot] of snapshot.docs.entries()) {
    const mapped = mapGrammarSnapshot(docSnapshot, index + 1);
    if (mapped) {
      items.push(mapped);
    }
  }

  items.sort(compareByOrderThenId);

  return items;
}

export async function fetchLessonCharactersByLessonId(
  lessonId: string,
): Promise<LessonCharacter[]> {
  const normalizedLessonId = normalizeString(lessonId);
  if (!normalizedLessonId) {
    return [];
  }

  const vocabularies =
    await fetchLessonVocabularyByLessonId(normalizedLessonId);

  const deduplicatedCharacters = new Map<string, string>();

  for (const vocabulary of vocabularies) {
    const source = vocabulary as FirestoreVocabularyCharacterSource;
    const titleZh = normalizeString(source.titleZh);
    const pinyin = normalizeString(source.pinyin);

    if (!titleZh) {
      continue;
    }

    for (const char of titleZh) {
      if (!deduplicatedCharacters.has(char)) {
        deduplicatedCharacters.set(char, pinyin);
      }
    }
  }

  return Array.from(deduplicatedCharacters.entries()).map(
    ([char, syllables]) => ({
      char,
      ...(syllables
        ? {
            pinyin: syllables,
          }
        : {}),
    }),
  );
}

export async function fetchLessonExercisesByLessonId(
  lessonId: string,
  options?: { source?: "cache-first" | "server" },
): Promise<IExercise[]> {
  const normalizedLessonId = normalizeString(lessonId);
  if (!normalizedLessonId) {
    return [];
  }

  const snapshot = await getLessonOrderedSnapshot({
    collectionName: EXERCISE_COLLECTION,
    lessonId: normalizedLessonId,
    source: options?.source,
  });

  const items: IExercise[] = [];

  for (const [index, docSnapshot] of snapshot.docs.entries()) {
    const mapped = mapExerciseSnapshot(docSnapshot, index + 1);
    if (mapped) {
      items.push(mapped);
    }
  }

  items.sort(compareByOrderThenId);

  return items;
}
