import { z } from "zod";
import {
  parseAutoFillJsonInput,
  safeParseAutoFillJsonInput,
} from "@/features/content/shared/autoFillJson";
import {
  stringifyPrettyJson,
  toPinyin,
} from "@/features/content/shared/helpers";
import type { CreateVocabularyValues } from "./schemas";

const vocabularyAutoFillItemSchema = z
  .object({
    titleZh: z.string().trim().min(1),
    titleEn: z.string().trim().min(1),
    partsOfSpeech: z.string().trim().min(1),
    reading: z.string().trim().optional(),
    pinyin: z.string().trim().optional(),
    audioUrl: z.string().trim().optional(),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const vocabularyAutoFillJsonSchema = z
  .object({
    items: z.array(vocabularyAutoFillItemSchema).min(1),
  })
  .strict();

type VocabularyDraft = z.infer<typeof vocabularyAutoFillItemSchema>;

export type VocabularyParseResult = {
  items: VocabularyDraft[];
  errorMessage: string | null;
};

type BuildVocabularyOptions = {
  defaultReading?: string;
};

export const VOCABULARY_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  items: [
    {
      titleZh: "锻炼",
      titleEn: "exercise, to work out",
      partsOfSpeech: "verb",
    },
    {
      titleZh: "眼镜",
      titleEn: "glasses, eyeglasses",
      partsOfSpeech: "noun",
    },
  ],
});

export function parseVocabularyPasteText(input: string) {
  return parseAutoFillJsonInput(
    input,
    vocabularyAutoFillJsonSchema,
    "Vocabulary auto-fill",
  ).items;
}

export function analyzeVocabularyPasteText(
  input: string,
): VocabularyParseResult {
  if (!input.trim()) {
    return {
      items: [],
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    vocabularyAutoFillJsonSchema,
    "Vocabulary auto-fill",
  );

  if (!parsed.ok) {
    return {
      items: [],
      errorMessage: parsed.error,
    };
  }

  return {
    items: parsed.data.items,
    errorMessage: null,
  };
}

export function buildVocabularyItemsFromPaste(
  input: string,
  options?: BuildVocabularyOptions,
): CreateVocabularyValues["items"] {
  const drafts = parseVocabularyPasteText(input);

  return drafts.map((draft, index) => ({
    reading: draft.reading ?? options?.defaultReading ?? "",
    titleZh: draft.titleZh,
    pinyin: draft.pinyin?.trim() || toPinyin(draft.titleZh),
    titleEn: draft.titleEn,
    partsOfSpeech: draft.partsOfSpeech,
    audioUrl: draft.audioUrl ?? "",
    order: index + 1,
  }));
}
