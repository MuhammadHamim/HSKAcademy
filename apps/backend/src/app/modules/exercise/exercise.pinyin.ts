import { toPinyinOrSelf } from "@/lib/utils/pinyin.js";

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function toStringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function hasOwn(payload: Record<string, unknown>, key: string) {
  return Object.prototype.hasOwnProperty.call(payload, key);
}

function resolveSourceText(
  record: Record<string, unknown>,
  sourceKeys: string | string[],
): string {
  const keys = Array.isArray(sourceKeys) ? sourceKeys : [sourceKeys];

  for (const key of keys) {
    const value = toStringValue(record[key]);
    if (value) {
      return value;
    }
  }

  return "";
}

function updateGeneratedPinyin(params: {
  record: Record<string, unknown>;
  sourceKeys: string | string[];
  targetKey: string;
  forceTargetKey?: boolean;
}) {
  const { record, sourceKeys, targetKey, forceTargetKey = false } = params;
  const sourceText = resolveSourceText(record, sourceKeys);

  if (!sourceText) {
    return false;
  }

  if (!forceTargetKey && !hasOwn(record, targetKey)) {
    return false;
  }

  const generated = toPinyinOrSelf(sourceText);
  const current = toStringValue(record[targetKey]);

  if (!generated || current === generated) {
    return false;
  }

  record[targetKey] = generated;
  return true;
}

function normalizeOptionPinyin(
  options: unknown,
  mode: "existing-only" | "ensure" = "existing-only",
): boolean {
  if (!Array.isArray(options)) {
    return false;
  }

  let changed = false;

  for (const option of options) {
    if (!option || typeof option !== "object" || Array.isArray(option)) {
      continue;
    }

    const optionRecord = option as Record<string, unknown>;
    const hasPinyin = hasOwn(optionRecord, "pinyin");
    const hasTextPinyin = hasOwn(optionRecord, "textPinyin");
    const shouldEnsurePinyin = mode === "ensure";

    if (!shouldEnsurePinyin && !hasPinyin && !hasTextPinyin) {
      continue;
    }

    changed =
      updateGeneratedPinyin({
        record: optionRecord,
        sourceKeys: ["zh", "text", "question", "sentenceZh", "sentence"],
        targetKey: "pinyin",
        forceTargetKey: shouldEnsurePinyin || hasPinyin,
      }) || changed;

    if (hasTextPinyin) {
      changed =
        updateGeneratedPinyin({
          record: optionRecord,
          sourceKeys: ["zh", "text", "question", "sentenceZh", "sentence"],
          targetKey: "textPinyin",
          forceTargetKey: true,
        }) || changed;
    }
  }

  return changed;
}

function normalizeRearrangeWordPinyin(words: unknown): boolean {
  if (!Array.isArray(words)) {
    return false;
  }

  let changed = false;

  for (const word of words) {
    if (!word || typeof word !== "object" || Array.isArray(word)) {
      continue;
    }

    changed =
      updateGeneratedPinyin({
        record: word as Record<string, unknown>,
        sourceKeys: ["zh", "textZh", "text"],
        targetKey: "pinyin",
        forceTargetKey: true,
      }) || changed;
  }

  return changed;
}

function normalizePictureToSentenceWordPinyin(word: unknown): boolean {
  if (!word || typeof word !== "object" || Array.isArray(word)) {
    return false;
  }

  return updateGeneratedPinyin({
    record: word as Record<string, unknown>,
    sourceKeys: ["zh", "textZh", "text"],
    targetKey: "pinyin",
    forceTargetKey: true,
  });
}

function normalizeQuestionLikePinyin(params: {
  question: Record<string, unknown>;
  forceQuestionPinyin: boolean;
}): boolean {
  const { question, forceQuestionPinyin } = params;

  let changed = false;

  changed =
    updateGeneratedPinyin({
      record: question,
      sourceKeys: [
        "zh",
        "questionZh",
        "question",
        "statement",
        "textZh",
        "sentenceZh",
        "sentence",
      ],
      targetKey: "pinyin",
      forceTargetKey: true,
    }) || changed;

  changed =
    updateGeneratedPinyin({
      record: question,
      sourceKeys: ["sentenceZh", "sentence"],
      targetKey: "sentencePinyin",
      forceTargetKey: true,
    }) || changed;

  changed =
    updateGeneratedPinyin({
      record: question,
      sourceKeys: ["passageZh", "passage", "contextZh"],
      targetKey: "passagePinyin",
      forceTargetKey: true,
    }) || changed;

  changed =
    updateGeneratedPinyin({
      record: question,
      sourceKeys: ["zh", "questionZh", "question", "statement", "textZh"],
      targetKey: "questionPinyin",
      forceTargetKey: forceQuestionPinyin,
    }) || changed;

  changed = normalizeOptionPinyin(question.options, "ensure") || changed;
  changed =
    normalizeEntries(question.questions, forceQuestionPinyin) || changed;
  changed = normalizeRearrangeWordPinyin(question.words) || changed;
  changed = normalizeRearrangeWordPinyin(question.sentences) || changed;
  changed = normalizePictureToSentenceWordPinyin(question.word) || changed;

  return changed;
}

function normalizeEntries(
  value: unknown,
  forceQuestionPinyin: boolean,
): boolean {
  if (!Array.isArray(value)) {
    return false;
  }

  let changed = false;

  for (const entry of value) {
    const record = toRecord(entry);
    if (Object.keys(record).length === 0) {
      continue;
    }

    changed =
      normalizeQuestionLikePinyin({
        question: record,
        forceQuestionPinyin,
      }) || changed;
  }

  return changed;
}

export function normalizeExercisePayloadPinyin(
  payload: Record<string, unknown>,
  type: string,
) {
  const forceQuestionPinyin = type === "choose-right-answers";
  const ensureRootOptionPinyin = type === "match-sentences";

  let changed = false;

  changed =
    normalizeOptionPinyin(
      payload.options,
      ensureRootOptionPinyin ? "ensure" : "existing-only",
    ) || changed;
  changed = normalizeEntries(payload.questions, forceQuestionPinyin) || changed;
  changed = normalizeEntries(payload.examples, forceQuestionPinyin) || changed;

  const exampleRecord = toRecord(payload.example);
  if (Object.keys(exampleRecord).length > 0) {
    changed =
      normalizeQuestionLikePinyin({
        question: exampleRecord,
        forceQuestionPinyin,
      }) || changed;
    payload.example = exampleRecord;
  }

  return changed;
}
