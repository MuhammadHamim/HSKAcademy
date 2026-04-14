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

  const synthesized = await synthesizeAdminAudioData(
    buildSynthesizeOptions(params.scope, params.text),
    params.accessToken,
  );

  const nextUrl = normalizeString(synthesized.url);
  if (!nextUrl) {
    throw new Error("Generated audio URL is empty.");
  }

  params.dedupeCache.set(textKey, nextUrl);
  return {
    url: nextUrl,
    mode: "generated",
  };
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

  const items = await fetchAdminVocabularyData(
    {
      course: courseId,
      lesson: lessonId,
      sort: "order",
      limit: 5000,
    },
    accessToken,
  );

  for (const item of items) {
    const text = normalizeString(item.titleZh);
    if (!text) {
      continue;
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
        accessToken,
      });

      applyCounter(result, audio.mode);

      if (audio.url === currentAudioUrl) {
        result.skipped += 1;
        continue;
      }

      await updateAdminVocabularyData(
        item._id,
        {
          audioUrl: audio.url,
        },
        accessToken,
      );
      result.updated += 1;
    } catch (error) {
      pushFailure(result, item._id, toErrorMessage(error));
    }
  }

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

  const readings = await fetchAdminReadingData(
    {
      course: courseId,
      lesson: lessonId,
      sort: "order",
      limit: 5000,
    },
    accessToken,
  );

  for (const reading of readings) {
    const contentBlocks = Array.isArray(reading.content) ? reading.content : [];
    if (contentBlocks.length === 0) {
      continue;
    }

    const nextContent = contentBlocks.map((block) => ({ ...block }));
    const changedLineIds: string[] = [];

    for (let index = 0; index < nextContent.length; index += 1) {
      const block = nextContent[index];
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
      const lineId = `${reading._id}:line-${lineOrder}`;

      try {
        const currentAudioUrl = normalizeString(block.textAudio);
        const audio = await resolveAudioUrlForText({
          scope: "reading-line",
          text,
          currentAudioUrl,
          forceRegenerate,
          dedupeCache,
          accessToken,
        });

        applyCounter(result, audio.mode);

        if (audio.url === currentAudioUrl) {
          result.skipped += 1;
          continue;
        }

        nextContent[index] = {
          ...block,
          textAudio: audio.url,
        };
        changedLineIds.push(lineId);
      } catch (error) {
        pushFailure(result, lineId, toErrorMessage(error));
      }
    }

    if (changedLineIds.length === 0) {
      continue;
    }

    try {
      await updateAdminReadingData(
        reading._id,
        {
          content: nextContent,
        },
        accessToken,
      );
      result.updated += changedLineIds.length;
    } catch (error) {
      const reason = toErrorMessage(error);
      for (const lineId of changedLineIds) {
        pushFailure(result, lineId, reason);
      }
    }
  }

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

  const grammarItems = await fetchAdminGrammarData(
    {
      course: courseId,
      lesson: lessonId,
      sort: "order",
      limit: 5000,
    },
    accessToken,
  );

  for (const grammar of grammarItems) {
    const examples = Array.isArray(grammar.examples) ? grammar.examples : [];
    if (examples.length === 0) {
      continue;
    }

    const nextExamples = examples.map((example) => ({ ...example }));
    const changedExampleIds: string[] = [];

    for (let index = 0; index < nextExamples.length; index += 1) {
      const example = nextExamples[index];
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
      const exampleId = `${grammar._id}:example-${exampleOrder}`;

      try {
        const currentAudioUrl = normalizeString(example.textAudio);
        const audio = await resolveAudioUrlForText({
          scope: "grammar-example",
          text,
          currentAudioUrl,
          forceRegenerate,
          dedupeCache,
          accessToken,
        });

        applyCounter(result, audio.mode);

        if (audio.url === currentAudioUrl) {
          result.skipped += 1;
          continue;
        }

        nextExamples[index] = {
          ...example,
          textAudio: audio.url,
        };
        changedExampleIds.push(exampleId);
      } catch (error) {
        pushFailure(result, exampleId, toErrorMessage(error));
      }
    }

    if (changedExampleIds.length === 0) {
      continue;
    }

    try {
      await updateAdminGrammarData(
        grammar._id,
        {
          examples: nextExamples as IGrammar["examples"],
        },
        accessToken,
      );
      result.updated += changedExampleIds.length;
    } catch (error) {
      const reason = toErrorMessage(error);
      for (const exampleId of changedExampleIds) {
        pushFailure(result, exampleId, reason);
      }
    }
  }

  return result;
}
