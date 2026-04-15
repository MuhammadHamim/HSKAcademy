import type {
  IGrammar,
  IReading,
  IVocabulary,
  LessonAudioGenerationFailure,
  LessonAudioGenerationResult,
  LessonAudioGenerationScope,
} from "@repo/types";
import { toErrorMessage } from "@/features/content/shared/helpers";
import { synthesizeAdminAudioData } from "@/features/content/services/admin-media-data.service";
import {
  fetchAdminGrammarData,
  updateAdminGrammarData,
} from "@/features/grammar/services/admin-grammar-data.service";
import {
  fetchAdminReadingData,
  updateAdminReadingData,
} from "@/features/readings/services/admin-reading-data.service";
import {
  fetchAdminVocabularyData,
  updateAdminVocabularyData,
} from "@/features/vocabulary/services/admin-vocabulary-data.service";

type FirestoreLessonAudioGenerationPayload = {
  course: string;
  lesson?: string;
  forceRegenerate?: boolean;
};

const AUDIO_SYNTH_SOURCE = "admin-panel";
const AUDIO_GENERATION_CONCURRENCY = 4;
const FIRESTORE_UPDATE_CONCURRENCY = 4;
const SCOPE_SYNTH_PURPOSE: Record<LessonAudioGenerationScope, string> = {
  vocabulary: "vocabulary-generated-audio",
  "reading-line": "reading-line-generated-audio",
  "grammar-example": "grammar-example-generated-audio",
};

function normalizeString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeTextKey(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

async function mapWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<void>,
): Promise<void> {
  if (items.length === 0) {
    return;
  }

  const maxConcurrency = Math.max(1, Math.floor(concurrency));
  const poolSize = Math.min(maxConcurrency, items.length);
  let cursor = 0;

  const runWorker = async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;

      await worker(items[index] as T, index);
    }
  };

  const workers = Array.from({ length: poolSize }, () => runWorker());
  await Promise.all(workers);
}

function ensureScopePayload(
  scope: LessonAudioGenerationScope,
  payload: FirestoreLessonAudioGenerationPayload,
): { courseId: string; lessonId: string; forceRegenerate: boolean } {
  const courseId = normalizeString(payload.course);
  const lessonId = normalizeString(payload.lesson);

  if (!courseId) {
    throw new Error(`${scope} audio generation requires course.`);
  }

  if (!lessonId) {
    throw new Error(`${scope} audio generation requires lesson.`);
  }

  return {
    courseId,
    lessonId,
    forceRegenerate: Boolean(payload.forceRegenerate),
  };
}

function createResult(
  scope: LessonAudioGenerationScope,
  courseId: string,
  lessonId: string,
): LessonAudioGenerationResult {
  return {
    scope,
    courseId,
    lessonId,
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

function pushFailure(
  result: LessonAudioGenerationResult,
  id: string,
  reason: string,
): void {
  result.failed += 1;
  result.failures.push({ id, reason });
}

function buildSynthesizeOptions(
  scope: LessonAudioGenerationScope,
  text: string,
): { text: string; source: string; purpose: string } {
  return {
    text,
    source: AUDIO_SYNTH_SOURCE,
    purpose: SCOPE_SYNTH_PURPOSE[scope],
  };
}

async function resolveAudioUrlForText(params: {
  scope: LessonAudioGenerationScope;
  text: string;
  currentAudioUrl: string;
  forceRegenerate: boolean;
  dedupeCache: Map<string, string>;
  dedupeInFlight: Map<string, Promise<string>>;
  accessToken?: string;
}): Promise<{ url: string; mode: "generated" | "reused" | "deduplicated" }> {
  const textKey = normalizeTextKey(params.text);
  const currentAudioUrl = normalizeString(params.currentAudioUrl);

  if (params.dedupeCache.has(textKey)) {
    const dedupedUrl = params.dedupeCache.get(textKey) ?? "";
    if (dedupedUrl) {
      return {
        url: dedupedUrl,
        mode: "deduplicated",
      };
    }
  }

  if (currentAudioUrl && !params.forceRegenerate) {
    params.dedupeCache.set(textKey, currentAudioUrl);
    return {
      url: currentAudioUrl,
      mode: "reused",
    };
  }

  const inFlight = params.dedupeInFlight.get(textKey);
  if (inFlight) {
    return {
      url: await inFlight,
      mode: "deduplicated",
    };
  }

  const generationPromise = (async () => {
    const synthesized = await synthesizeAdminAudioData(
      buildSynthesizeOptions(params.scope, params.text),
      params.accessToken,
    );

    const nextUrl = normalizeString(synthesized.url);
    if (!nextUrl) {
      throw new Error("Generated audio URL is empty.");
    }

    params.dedupeCache.set(textKey, nextUrl);
    return nextUrl;
  })();

  params.dedupeInFlight.set(textKey, generationPromise);

  try {
    return {
      url: await generationPromise,
      mode: "generated",
    };
  } finally {
    params.dedupeInFlight.delete(textKey);
  }
}

function applyCounter(
  result: LessonAudioGenerationResult,
  mode: "generated" | "reused" | "deduplicated",
): void {
  if (mode === "generated") {
    result.generated += 1;
    return;
  }

  if (mode === "reused") {
    result.reused += 1;
    return;
  }

  result.deduplicated += 1;
}

export async function generateVocabularyLessonAudioInFirestore(
  payload: FirestoreLessonAudioGenerationPayload,
  accessToken?: string,
): Promise<LessonAudioGenerationResult> {
  const { courseId, lessonId, forceRegenerate } = ensureScopePayload(
    "vocabulary",
    payload,
  );
  const result = createResult("vocabulary", courseId, lessonId);
  const dedupeCache = new Map<string, string>();
  const dedupeInFlight = new Map<string, Promise<string>>();

  const items = await fetchAdminVocabularyData(
    {
      course: courseId,
      lesson: lessonId,
      sort: "order",
      limit: 5000,
    },
    accessToken,
  );

  const pendingUpdates: Array<{ id: string; audioUrl: string }> = [];

  await mapWithConcurrency(
    items,
    AUDIO_GENERATION_CONCURRENCY,
    async (item) => {
      const text = normalizeString(item.titleZh);
      if (!text) {
        return;
      }

      result.total += 1;

      try {
        const currentAudioUrl = normalizeString(item.audioUrl);
        const audio = await resolveAudioUrlForText({
          scope: "vocabulary",
          text,
          currentAudioUrl,
          forceRegenerate,
          dedupeCache,
          dedupeInFlight,
          accessToken,
        });

        applyCounter(result, audio.mode);

        if (audio.url === currentAudioUrl) {
          result.skipped += 1;
          return;
        }

        pendingUpdates.push({
          id: item._id,
          audioUrl: audio.url,
        });
      } catch (error) {
        pushFailure(result, item._id, toErrorMessage(error));
      }
    },
  );

  await mapWithConcurrency(
    pendingUpdates,
    FIRESTORE_UPDATE_CONCURRENCY,
    async (update) => {
      try {
        await updateAdminVocabularyData(
          update.id,
          {
            audioUrl: update.audioUrl,
          },
          accessToken,
        );
        result.updated += 1;
      } catch (error) {
        pushFailure(result, update.id, toErrorMessage(error));
      }
    },
  );

  return result;
}

export async function generateReadingLessonAudioInFirestore(
  payload: FirestoreLessonAudioGenerationPayload,
  accessToken?: string,
): Promise<LessonAudioGenerationResult> {
  const { courseId, lessonId, forceRegenerate } = ensureScopePayload(
    "reading-line",
    payload,
  );
  const result = createResult("reading-line", courseId, lessonId);
  const dedupeCache = new Map<string, string>();
  const dedupeInFlight = new Map<string, Promise<string>>();

  const readings = await fetchAdminReadingData(
    {
      course: courseId,
      lesson: lessonId,
      sort: "order",
      limit: 5000,
    },
    accessToken,
  );

  const readingMutations = readings
    .map((reading) => {
      const contentBlocks = Array.isArray(reading.content)
        ? reading.content
        : [];

      if (contentBlocks.length === 0) {
        return null;
      }

      return {
        readingId: reading._id,
        nextContent: contentBlocks.map((block) => ({ ...block })),
        changedLineIds: [] as string[],
      };
    })
    .filter(
      (
        mutation,
      ): mutation is {
        readingId: string;
        nextContent: IReading["content"];
        changedLineIds: string[];
      } => mutation !== null,
    );

  await mapWithConcurrency(
    readingMutations,
    AUDIO_GENERATION_CONCURRENCY,
    async (mutation) => {
      for (let index = 0; index < mutation.nextContent.length; index += 1) {
        const block = mutation.nextContent[index];
        if (!block) {
          continue;
        }

        const text = normalizeString(block.textZh);
        if (!text) {
          continue;
        }

        result.total += 1;

        const lineOrder =
          typeof block.order === "number" && Number.isFinite(block.order)
            ? block.order
            : index + 1;
        const lineId = `${mutation.readingId}:line-${lineOrder}`;

        try {
          const currentAudioUrl = normalizeString(block.textAudio);
          const audio = await resolveAudioUrlForText({
            scope: "reading-line",
            text,
            currentAudioUrl,
            forceRegenerate,
            dedupeCache,
            dedupeInFlight,
            accessToken,
          });

          applyCounter(result, audio.mode);

          if (audio.url === currentAudioUrl) {
            result.skipped += 1;
            continue;
          }

          mutation.nextContent[index] = {
            ...block,
            textAudio: audio.url,
          };
          mutation.changedLineIds.push(lineId);
        } catch (error) {
          pushFailure(result, lineId, toErrorMessage(error));
        }
      }
    },
  );

  const pendingUpdates = readingMutations.filter(
    (mutation) => mutation.changedLineIds.length > 0,
  );

  await mapWithConcurrency(
    pendingUpdates,
    FIRESTORE_UPDATE_CONCURRENCY,
    async (mutation) => {
      try {
        await updateAdminReadingData(
          mutation.readingId,
          {
            content: mutation.nextContent,
          },
          accessToken,
        );
        result.updated += mutation.changedLineIds.length;
      } catch (error) {
        const reason = toErrorMessage(error);
        for (const lineId of mutation.changedLineIds) {
          pushFailure(result, lineId, reason);
        }
      }
    },
  );

  return result;
}

export async function generateGrammarLessonAudioInFirestore(
  payload: FirestoreLessonAudioGenerationPayload,
  accessToken?: string,
): Promise<LessonAudioGenerationResult> {
  const { courseId, lessonId, forceRegenerate } = ensureScopePayload(
    "grammar-example",
    payload,
  );
  const result = createResult("grammar-example", courseId, lessonId);
  const dedupeCache = new Map<string, string>();
  const dedupeInFlight = new Map<string, Promise<string>>();

  const grammarItems = await fetchAdminGrammarData(
    {
      course: courseId,
      lesson: lessonId,
      sort: "order",
      limit: 5000,
    },
    accessToken,
  );

  const grammarMutations = grammarItems
    .map((grammar) => {
      const examples = Array.isArray(grammar.examples) ? grammar.examples : [];

      if (examples.length === 0) {
        return null;
      }

      return {
        grammarId: grammar._id,
        nextExamples: examples.map((example) => ({ ...example })),
        changedExampleIds: [] as string[],
      };
    })
    .filter(
      (
        mutation,
      ): mutation is {
        grammarId: string;
        nextExamples: IGrammar["examples"];
        changedExampleIds: string[];
      } => mutation !== null,
    );

  await mapWithConcurrency(
    grammarMutations,
    AUDIO_GENERATION_CONCURRENCY,
    async (mutation) => {
      for (let index = 0; index < mutation.nextExamples.length; index += 1) {
        const example = mutation.nextExamples[index];
        if (!example) {
          continue;
        }

        const text = normalizeString(example.textZh);
        if (!text) {
          continue;
        }

        result.total += 1;

        const exampleOrder =
          typeof example.order === "number" && Number.isFinite(example.order)
            ? example.order
            : index + 1;
        const exampleId = `${mutation.grammarId}:example-${exampleOrder}`;

        try {
          const currentAudioUrl = normalizeString(example.textAudio);
          const audio = await resolveAudioUrlForText({
            scope: "grammar-example",
            text,
            currentAudioUrl,
            forceRegenerate,
            dedupeCache,
            dedupeInFlight,
            accessToken,
          });

          applyCounter(result, audio.mode);

          if (audio.url === currentAudioUrl) {
            result.skipped += 1;
            continue;
          }

          mutation.nextExamples[index] = {
            ...example,
            textAudio: audio.url,
          };
          mutation.changedExampleIds.push(exampleId);
        } catch (error) {
          pushFailure(result, exampleId, toErrorMessage(error));
        }
      }
    },
  );

  const pendingUpdates = grammarMutations.filter(
    (mutation) => mutation.changedExampleIds.length > 0,
  );

  await mapWithConcurrency(
    pendingUpdates,
    FIRESTORE_UPDATE_CONCURRENCY,
    async (mutation) => {
      try {
        await updateAdminGrammarData(
          mutation.grammarId,
          {
            examples: mutation.nextExamples as IGrammar["examples"],
          },
          accessToken,
        );
        result.updated += mutation.changedExampleIds.length;
      } catch (error) {
        const reason = toErrorMessage(error);
        for (const exampleId of mutation.changedExampleIds) {
          pushFailure(result, exampleId, reason);
        }
      }
    },
  );

  return result;
}
