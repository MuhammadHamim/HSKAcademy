import { z } from "zod";
import {
  parseAutoFillJsonInput,
  safeParseAutoFillJsonInput,
} from "@/features/content/shared/autoFillJson";
import {
  stringifyPrettyJson,
  toPinyin,
} from "@/features/content/shared/helpers";
import type { CreateGrammarValues } from "./schemas";

const grammarAutoFillExampleSchema = z
  .object({
    textZh: z.string().trim().min(1),
    textEn: z.string().trim().min(1),
    textPinyin: z.string().trim().optional(),
    textAudio: z.string().trim().optional(),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const grammarAutoFillItemSchema = z
  .object({
    reading: z.string().trim().optional(),
    title: z.string().trim().min(1),
    explanation: z.string().trim().min(1),
    structure: z.string().trim().min(1),
    examples: z.array(grammarAutoFillExampleSchema).min(1),
    order: z.coerce.number().int().min(1).optional(),
  })
  .strict();

const grammarAutoFillJsonSchema = z
  .object({
    items: z.array(grammarAutoFillItemSchema).min(1),
  })
  .strict();

type GrammarDraft = z.infer<typeof grammarAutoFillItemSchema>;

export const GRAMMAR_JSON_FORMAT_EXAMPLE = stringifyPrettyJson({
  items: [
    {
      title: "Adjective Structure 又...又...",
      explanation:
        "Indicates that the subject has two qualities at the same time.",
      structure: "Subject + 又 + Adj1 + 又 + Adj2",
      examples: [
        {
          textZh: "他又年轻又帅。",
          textEn: "He is both young and handsome.",
        },
      ],
    },
  ],
});

function toHtmlParagraphs(text: string) {
  const normalized = text.trim();
  if (!normalized) return "";

  if (/<\/?(p|ul|ol|li|strong|em|br)[\s>]/i.test(normalized)) {
    return normalized;
  }

  return normalized
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => `<p>${line}</p>`)
    .join("");
}

export function parseGrammarPasteText(input: string): GrammarDraft[] {
  return parseAutoFillJsonInput(
    input,
    grammarAutoFillJsonSchema,
    "Grammar auto-fill",
  ).items;
}

export function analyzeGrammarPasteText(input: string) {
  if (!input.trim()) {
    return {
      items: [] as GrammarDraft[],
      errorMessage: null,
    };
  }

  const parsed = safeParseAutoFillJsonInput(
    input,
    grammarAutoFillJsonSchema,
    "Grammar auto-fill",
  );

  if (!parsed.ok) {
    return {
      items: [] as GrammarDraft[],
      errorMessage: parsed.error,
    };
  }

  return {
    items: parsed.data.items,
    errorMessage: null,
  };
}

export function buildGrammarItemsFromPaste(
  input: string,
): CreateGrammarValues["items"] {
  const drafts = parseGrammarPasteText(input);

  return drafts.map((draft, draftIndex) => ({
    reading: draft.reading ?? "",
    title: draft.title,
    order: draftIndex + 1,
    explanation: toHtmlParagraphs(draft.explanation),
    structure: draft.structure,
    examples: draft.examples.map((example, lineIndex) => ({
      textZh: example.textZh,
      textEn: example.textEn,
      textPinyin: example.textPinyin?.trim() || toPinyin(example.textZh),
      textAudio: example.textAudio ?? "",
      order: lineIndex + 1,
    })),
  }));
}
