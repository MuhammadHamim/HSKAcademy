import { pinyin } from "pinyin-pro";
import type { ExerciseType } from "@repo/types";
import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  ChooseRightAnswersPassageDraft,
  ChooseRightAnswersPassageExampleDraft,
  ChooseRightAnswersSubQuestionDraft,
  PictureChoiceExampleDraft,
  PictureChoiceQuestionDraft,
  PictureToSentenceExampleDraft,
  PictureToSentenceQuestionDraft,
  PictureToSentenceWordDraft,
  PictureDraft,
  QuestionWithAnswerDraft,
  QuestionWithOptionsExampleDraft,
  QuestionWithOptionsDraft,
  RearrangeExampleDraft,
  RearrangeQuestionDraft,
  RearrangeWordDraft,
  TrueFalsePictureExampleDraft,
  TrueFalsePictureQuestionDraft,
  TrueFalseSentenceExampleDraft,
  TrueFalseSentenceQuestionDraft,
} from "./types";

const ORDER_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const ANSWER_ORDER_PATTERN = /\b([A-F])\b/i;
const ANSWER_ORDER_VALUES = new Set(["A", "B", "C", "D", "E", "F"]);

export function toTonePinyin(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return "";
  }

  return pinyin(trimmed, {
    toneType: "symbol",
    type: "array",
    nonZh: "consecutive",
  })
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

export function autofillPinyinFromZh(
  zh: string,
  _existingPinyin: string,
): string {
  return toTonePinyin(zh);
}

export function toOrderLetter(index: number) {
  return ORDER_LETTERS[index] ?? `X${index + 1}`;
}

function toOrderLetters(value: number) {
  let normalized = Math.max(1, Math.trunc(value));
  let result = "";

  while (normalized > 0) {
    const offset = (normalized - 1) % 26;
    result = String.fromCharCode(65 + offset) + result;
    normalized = Math.floor((normalized - 1) / 26);
  }

  return result;
}

export function toStringValue(value: unknown) {
  return typeof value === "string" ? value : "";
}

export function toNumberValue(value: unknown, fallback: number) {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function toBooleanValue(value: unknown, fallback = false) {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }

  return fallback;
}

export function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function toFirstExampleRecord(payload: Record<string, unknown>) {
  const examples = Array.isArray(payload.examples) ? payload.examples : [];
  for (const example of examples) {
    const record = toRecord(example);
    if (Object.keys(record).length > 0) {
      return record;
    }
  }

  return toRecord(payload.example);
}

function normalizeOrderValue(value: unknown, fallbackIndex: number) {
  const raw = toStringValue(value).trim().toUpperCase();
  return raw || toOrderLetter(fallbackIndex);
}

function normalizeOptionDraft(
  value: unknown,
  index: number,
): CanonicalOptionDraft | null {
  if (typeof value === "string") {
    const text = value.trim();
    if (!text) {
      return null;
    }

    return {
      zh: text,
      en: text,
      pinyin: toTonePinyin(text),
      order: toOrderLetter(index),
    };
  }

  const source = toRecord(value);
  if (Object.keys(source).length === 0) {
    return null;
  }

  const zh = toStringValue(source.zh || source.text || source.en).trim();
  const en = toStringValue(source.en || source.text || source.zh).trim();
  const pinyin = toStringValue(source.pinyin).trim() || toTonePinyin(zh);

  return {
    zh,
    en,
    pinyin,
    order: normalizeOrderValue(source.order || source.id, index),
  };
}

function resolveLegacyAnswerOrder(
  rawAnswer: string,
  options: CanonicalOptionDraft[],
  fallbackOrder: string,
) {
  const trimmedAnswer = rawAnswer.trim();
  if (!trimmedAnswer) {
    return fallbackOrder;
  }

  const parsedOrder = trimmedAnswer.match(ANSWER_ORDER_PATTERN)?.[1];
  if (parsedOrder) {
    return parsedOrder.toUpperCase();
  }

  const matchedOption = options.find((option) => {
    const zh = option.zh.trim();
    const en = option.en.trim();
    return trimmedAnswer === zh || trimmedAnswer === en;
  });

  return matchedOption?.order.trim().toUpperCase() || fallbackOrder;
}

function createOptionsFromPairs(
  pairs: Array<Record<string, unknown>>,
): CanonicalOptionDraft[] {
  const options: CanonicalOptionDraft[] = [];
  const seen = new Set<string>();

  pairs.forEach((pair) => {
    const right = toStringValue(pair.right).trim();
    if (!right) {
      return;
    }

    if (seen.has(right)) {
      return;
    }

    seen.add(right);
    options.push({
      zh: right,
      en: right,
      pinyin: toTonePinyin(right),
      order: toOrderLetter(options.length),
    });
  });

  return options;
}

export function createDefaultCanonicalOption(
  index: number,
): CanonicalOptionDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: toOrderLetter(index),
  };
}

export function createDefaultQuestionWithOptions(
  index: number,
): QuestionWithOptionsDraft {
  const defaultOptions = [
    createDefaultCanonicalOption(0),
    createDefaultCanonicalOption(1),
  ];

  return {
    zh: "",
    en: "",
    pinyin: "",
    order: index + 1,
    answer: defaultOptions[0]?.order ?? "A",
    passageZh: "",
    passageEn: "",
    passagePinyin: "",
    questionPinyin: "",
    options: defaultOptions,
  };
}

export function createDefaultQuestionWithOptionsExample(): QuestionWithOptionsExampleDraft {
  return {
    ...createDefaultQuestionWithOptions(0),
    order: 0,
  };
}

export function createDefaultChooseRightAnswersSubQuestion(
  index: number,
): ChooseRightAnswersSubQuestionDraft {
  const defaultOptions = [
    createDefaultCanonicalOption(0),
    createDefaultCanonicalOption(1),
  ];

  return {
    zh: "",
    en: "",
    questionPinyin: "",
    order: index + 1,
    options: defaultOptions,
    answer: defaultOptions[0]?.order ?? "A",
  };
}

export function createDefaultChooseRightAnswersPassage(
  index: number,
): ChooseRightAnswersPassageDraft {
  return {
    order: index + 1,
    passageZh: "",
    passageEn: "",
    passagePinyin: "",
    questions: [createDefaultChooseRightAnswersSubQuestion(0)],
  };
}

export function createDefaultChooseRightAnswersPassageExample(): ChooseRightAnswersPassageExampleDraft {
  return {
    ...createDefaultChooseRightAnswersPassage(0),
    order: 0,
  };
}

export function createDefaultQuestionWithAnswer(
  index: number,
): QuestionWithAnswerDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: index + 1,
    answer: "A",
  };
}

export function createDefaultBankOptionsExample(): BankOptionsExampleDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: 0,
    answer: "A",
  };
}

export function createDefaultPicture(index: number): PictureDraft {
  return {
    url: "",
    order: toOrderLetter(index),
  };
}

export function createDefaultPictureChoiceQuestion(
  index: number,
): PictureChoiceQuestionDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: index + 1,
    answer: "A",
  };
}

export function createDefaultPictureChoiceExample(): PictureChoiceExampleDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: 0,
    answer: "A",
  };
}

export function createDefaultTrueFalseSentenceQuestion(
  index: number,
): TrueFalseSentenceQuestionDraft {
  return {
    sentenceZh: "",
    sentenceEn: "",
    sentencePinyin: "",
    zh: "",
    en: "",
    pinyin: "",
    order: index + 1,
    answer: true,
  };
}

export function createDefaultTrueFalseSentenceExample(): TrueFalseSentenceExampleDraft {
  return {
    ...createDefaultTrueFalseSentenceQuestion(0),
    order: 0,
  };
}

export function createDefaultTrueFalsePictureQuestion(
  index: number,
): TrueFalsePictureQuestionDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: index + 1,
    answer: true,
    picture: "",
  };
}

export function createDefaultTrueFalsePictureExample(): TrueFalsePictureExampleDraft {
  return {
    ...createDefaultTrueFalsePictureQuestion(0),
    order: 0,
  };
}

export function createDefaultRearrangeWord(index: number): RearrangeWordDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
    order: index + 1,
  };
}

export function createDefaultRearrangeQuestion(
  index: number,
  type: ExerciseType = "rearrange-words",
): RearrangeQuestionDraft {
  const usesSentenceLabels = type === "rearrange-sentences";
  return {
    order: index + 1,
    sentenceZh: "",
    sentenceEn: "",
    sentencePinyin: "",
    answerOrder: "AB",
    words: [
      {
        ...createDefaultRearrangeWord(0),
        order: usesSentenceLabels ? "A" : 1,
      },
      {
        ...createDefaultRearrangeWord(1),
        order: usesSentenceLabels ? "B" : 2,
      },
    ],
  };
}

export function createDefaultRearrangeExample(
  type: ExerciseType = "rearrange-words",
): RearrangeExampleDraft {
  return {
    ...createDefaultRearrangeQuestion(0, type),
    order: 0,
  };
}

export function createDefaultPictureToSentenceQuestion(
  index: number,
): PictureToSentenceQuestionDraft {
  return {
    order: index + 1,
    picture: "",
    word: createDefaultPictureToSentenceWord(),
    sentenceZh: "",
    sentenceEn: "",
    sentencePinyin: "",
  };
}

export function createDefaultPictureToSentenceWord(): PictureToSentenceWordDraft {
  return {
    zh: "",
    en: "",
    pinyin: "",
  };
}

export function createDefaultPictureToSentenceExample(): PictureToSentenceExampleDraft {
  return {
    ...createDefaultPictureToSentenceQuestion(0),
    order: 0,
  };
}

export function normalizeOptions(value: unknown): CanonicalOptionDraft[] {
  const optionRecords = Array.isArray(value) ? value : [];
  const mapped = optionRecords
    .map((option, index) => normalizeOptionDraft(option, index))
    .filter(
      (
        option,
      ): option is {
        zh: string;
        en: string;
        pinyin: string;
        order: string;
      } => option !== null,
    );

  return mapped.length > 0
    ? mapped
    : [createDefaultCanonicalOption(0), createDefaultCanonicalOption(1)];
}

export function readQuestionsWithOptions(
  payload: Record<string, unknown>,
  includePassageFields: boolean,
  useQuestionPinyinField = includePassageFields,
): QuestionWithOptionsDraft[] {
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const mapped = questionRecords.map((question, index) => {
    const source = toRecord(question);
    const options = normalizeOptions(source.options);
    const questionZh = toStringValue(source.zh);
    const questionPinyin =
      toStringValue(source.questionPinyin || source.pinyin) ||
      toTonePinyin(questionZh);
    const passageZh = includePassageFields
      ? toStringValue(source.passageZh)
      : "";
    const passagePinyin = includePassageFields
      ? toStringValue(source.passagePinyin) || toTonePinyin(passageZh)
      : "";

    return {
      zh: questionZh,
      en: toStringValue(source.en),
      pinyin: useQuestionPinyinField
        ? toStringValue(source.pinyin)
        : questionPinyin,
      order: toNumberValue(source.order, index + 1),
      answer: toStringValue(source.answer) || options[0]?.order || "A",
      passageZh,
      passageEn: includePassageFields ? toStringValue(source.passageEn) : "",
      passagePinyin,
      questionPinyin: useQuestionPinyinField ? questionPinyin : "",
      options,
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultQuestionWithOptions(0)];
}

export function readQuestionOptionsExample(
  payload: Record<string, unknown>,
  includePassageFields: boolean,
  useQuestionPinyinField = includePassageFields,
): QuestionWithOptionsExampleDraft {
  const directExample = toFirstExampleRecord(payload);
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const firstQuestion = toRecord(questionRecords[0]);

  const source =
    Object.keys(directExample).length > 0
      ? directExample
      : Object.keys(firstQuestion).length > 0
        ? firstQuestion
        : null;

  if (!source) {
    return createDefaultQuestionWithOptionsExample();
  }

  const options = normalizeOptions(source.options);
  const questionZh = toStringValue(source.zh);
  const questionPinyin =
    toStringValue(source.questionPinyin || source.pinyin) ||
    toTonePinyin(questionZh);
  const passageZh = includePassageFields ? toStringValue(source.passageZh) : "";
  const passagePinyin = includePassageFields
    ? toStringValue(source.passagePinyin) || toTonePinyin(passageZh)
    : "";

  return {
    zh: questionZh,
    en: toStringValue(source.en),
    pinyin: useQuestionPinyinField
      ? toStringValue(source.pinyin)
      : questionPinyin,
    order: toNumberValue(source.order, 0),
    answer: toStringValue(source.answer) || options[0]?.order || "A",
    passageZh,
    passageEn: includePassageFields ? toStringValue(source.passageEn) : "",
    passagePinyin,
    questionPinyin: useQuestionPinyinField ? questionPinyin : "",
    options,
  };
}

function readChooseRightSubQuestionDraft(
  source: Record<string, unknown>,
  fallbackOrder: number,
): ChooseRightAnswersSubQuestionDraft {
  const options = normalizeOptions(source.options);
  const zh = toStringValue(source.zh || source.question || source.questionZh);
  const en = toStringValue(source.en || source.questionEn || source.textEn);

  return {
    zh,
    en,
    questionPinyin:
      toStringValue(source.questionPinyin || source.pinyin) || toTonePinyin(zh),
    order: toNumberValue(source.order, fallbackOrder),
    options,
    answer: resolveLegacyAnswerOrder(
      toStringValue(
        source.answer || source.correctOptionId || source.correctAnswer,
      ),
      options,
      options[0]?.order || "A",
    ),
  };
}

function readChooseRightPassageDraft(
  source: Record<string, unknown>,
  fallbackOrder: number,
): ChooseRightAnswersPassageDraft {
  const nestedQuestionRecords = Array.isArray(source.questions)
    ? source.questions
    : [];

  const parsedQuestions = nestedQuestionRecords
    .map((entry, index) =>
      readChooseRightSubQuestionDraft(toRecord(entry), index + 1),
    )
    .filter((entry) =>
      Boolean(
        entry.zh.trim() ||
        entry.en.trim() ||
        entry.questionPinyin.trim() ||
        entry.options.some(
          (option) =>
            option.zh.trim() || option.en.trim() || option.pinyin.trim(),
        ),
      ),
    );

  const hasNestedQuestions = parsedQuestions.length > 0;

  const fallbackFromFlat = hasNestedQuestions
    ? []
    : [readChooseRightSubQuestionDraft(source, 1)];

  const questions =
    hasNestedQuestions || fallbackFromFlat.some((entry) => entry.zh || entry.en)
      ? hasNestedQuestions
        ? parsedQuestions
        : fallbackFromFlat
      : [createDefaultChooseRightAnswersSubQuestion(0)];

  const passageZh = toStringValue(
    source.passageZh || source.passage || source.contextZh,
  );
  const passageEn = toStringValue(
    source.passageEn || source.passageEnglish || source.contextEn,
  );

  return {
    order: toNumberValue(source.order, fallbackOrder),
    passageZh,
    passageEn,
    passagePinyin:
      toStringValue(
        source.passagePinyin || source.passageZhPinyin || source.contextPinyin,
      ) || toTonePinyin(passageZh),
    questions,
  };
}

export function readChooseRightAnswersPassages(
  payload: Record<string, unknown>,
): ChooseRightAnswersPassageDraft[] {
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];

  const parsedPassages = questionRecords
    .map((entry, index) =>
      readChooseRightPassageDraft(toRecord(entry), index + 1),
    )
    .filter((entry) =>
      Boolean(
        entry.passageZh.trim() ||
        entry.passageEn.trim() ||
        entry.passagePinyin.trim() ||
        entry.questions.some((question) =>
          Boolean(question.zh.trim() || question.en.trim()),
        ),
      ),
    );

  const groupedPassages = new Map<string, ChooseRightAnswersPassageDraft>();
  const mappedPassages = parsedPassages.map((passage) => {
    const passageKey = [
      passage.passageZh.trim(),
      passage.passageEn.trim(),
      passage.passagePinyin.trim(),
    ].join("\u0000");

    if (!passageKey.replace(/\u0000/g, "").trim()) {
      return passage;
    }

    const existing = groupedPassages.get(passageKey);
    if (!existing) {
      groupedPassages.set(passageKey, passage);
      return passage;
    }

    existing.questions.push(...passage.questions);
    return null;
  }).filter((passage): passage is ChooseRightAnswersPassageDraft => passage !== null);

  if (mappedPassages.length > 0) {
    return mappedPassages;
  }

  const fallbackFromPayload = readChooseRightPassageDraft(payload, 1);
  const hasFallbackContent =
    fallbackFromPayload.passageZh.trim() ||
    fallbackFromPayload.passageEn.trim() ||
    fallbackFromPayload.questions.some((question) =>
      Boolean(question.zh.trim() || question.en.trim()),
    );

  return hasFallbackContent
    ? [fallbackFromPayload]
    : [createDefaultChooseRightAnswersPassage(0)];
}

export function readChooseRightAnswersPassageExample(
  payload: Record<string, unknown>,
): ChooseRightAnswersPassageExampleDraft {
  const source = toFirstExampleRecord(payload);

  if (Object.keys(source).length > 0) {
    const parsed = readChooseRightPassageDraft(source, 0);
    return {
      ...parsed,
      order: toNumberValue(source.order, 0),
    };
  }

  const firstPassage = readChooseRightAnswersPassages(payload)[0];
  if (firstPassage) {
    return {
      ...firstPassage,
      order: 0,
    };
  }

  return createDefaultChooseRightAnswersPassageExample();
}

export function readOptionBank(
  payload: Record<string, unknown>,
): CanonicalOptionDraft[] {
  const normalized = normalizeOptions(payload.options);
  const hasMeaningfulOptions = normalized.some(
    (option) => option.zh.trim() || option.en.trim() || option.pinyin.trim(),
  );

  if (hasMeaningfulOptions) {
    return normalized;
  }

  const pairs = Array.isArray(payload.pairs)
    ? payload.pairs.map((pair) => toRecord(pair))
    : [];
  const derivedFromPairs = createOptionsFromPairs(pairs);

  return derivedFromPairs.length > 0 ? derivedFromPairs : normalized;
}

export function readQuestionsWithAnswers(
  payload: Record<string, unknown>,
  optionBank: CanonicalOptionDraft[],
): QuestionWithAnswerDraft[] {
  const defaultAnswer =
    optionBank
      .map((option) => option.order.trim().toUpperCase())
      .find((order) => Boolean(order)) ?? "A";

  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const mapped = questionRecords.map((question, index) => {
    const source = toRecord(question);
    const rawAnswer = toStringValue(source.answer);
    const zh = toStringValue(source.zh);

    return {
      zh,
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
      order: toNumberValue(source.order, index + 1),
      answer: resolveLegacyAnswerOrder(rawAnswer, optionBank, defaultAnswer),
    };
  });

  if (mapped.length > 0) {
    return mapped;
  }

  const sentence = toStringValue(payload.sentence).trim();
  const correctAnswer = toStringValue(payload.correctAnswer).trim();
  if (sentence || correctAnswer) {
    return [
      {
        zh: sentence,
        en: sentence,
        pinyin: toTonePinyin(sentence),
        order: 1,
        answer: resolveLegacyAnswerOrder(
          correctAnswer,
          optionBank,
          defaultAnswer,
        ),
      },
    ];
  }

  const pairs = Array.isArray(payload.pairs)
    ? payload.pairs.map((pair) => toRecord(pair))
    : [];
  if (pairs.length > 0) {
    const pairQuestions = pairs
      .map((pair, index) => {
        const left = toStringValue(pair.left).trim();
        const right = toStringValue(pair.right).trim();
        if (!left && !right) {
          return null;
        }

        return {
          zh: left,
          en: left,
          pinyin: toTonePinyin(left),
          order: index + 1,
          answer: resolveLegacyAnswerOrder(right, optionBank, defaultAnswer),
        };
      })
      .filter(
        (
          question,
        ): question is {
          zh: string;
          en: string;
          pinyin: string;
          order: number;
          answer: string;
        } => question !== null,
      );

    if (pairQuestions.length > 0) {
      return pairQuestions;
    }
  }

  return [createDefaultQuestionWithAnswer(0)];
}

export function readBankOptionsExample(
  payload: Record<string, unknown>,
): BankOptionsExampleDraft {
  const source = toFirstExampleRecord(payload);

  if (Object.keys(source).length === 0) {
    return createDefaultBankOptionsExample();
  }

  const zh = toStringValue(source.zh);

  return {
    zh,
    en: toStringValue(source.en),
    pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
    order: toNumberValue(source.order, 0),
    answer: (toStringValue(source.answer) || "A").toUpperCase(),
  };
}

export function readPictures(payload: Record<string, unknown>): PictureDraft[] {
  const records = Array.isArray(payload.pictures) ? payload.pictures : [];
  const mapped = records.map((picture, index) => {
    const source = toRecord(picture);
    return {
      url: toStringValue(source.url),
      order: toStringValue(source.order) || toOrderLetter(index),
    };
  });

  return mapped.length > 0
    ? mapped
    : [createDefaultPicture(0), createDefaultPicture(1)];
}

export function readPictureChoiceQuestions(
  payload: Record<string, unknown>,
): PictureChoiceQuestionDraft[] {
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, index) => {
    const source = toRecord(question);
    const zh = toStringValue(source.zh);

    return {
      zh,
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
      order: toNumberValue(source.order, index + 1),
      answer: (toStringValue(source.answer) || "A").toUpperCase(),
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultPictureChoiceQuestion(0)];
}

export function readPictureChoiceExample(
  payload: Record<string, unknown>,
): PictureChoiceExampleDraft {
  const source = toFirstExampleRecord(payload);

  if (Object.keys(source).length === 0) {
    return createDefaultPictureChoiceExample();
  }

  const zh = toStringValue(source.zh);

  return {
    zh,
    en: toStringValue(source.en),
    pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
    order: toNumberValue(source.order, 0),
    answer: (toStringValue(source.answer) || "A").toUpperCase(),
  };
}

export function readTrueFalseSentenceQuestions(
  payload: Record<string, unknown>,
): TrueFalseSentenceQuestionDraft[] {
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, index) => {
    const source = toRecord(question);
    const sentenceZh = toStringValue(source.sentenceZh);
    const zh = toStringValue(source.zh);

    return {
      sentenceZh,
      sentenceEn: toStringValue(source.sentenceEn),
      sentencePinyin:
        toStringValue(source.sentencePinyin) || toTonePinyin(sentenceZh),
      zh,
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
      order: toNumberValue(source.order, index + 1),
      answer: toBooleanValue(source.answer, true),
    };
  });

  return mapped.length > 0
    ? mapped
    : [createDefaultTrueFalseSentenceQuestion(0)];
}

export function readTrueFalseSentenceExample(
  payload: Record<string, unknown>,
): TrueFalseSentenceExampleDraft {
  const directExample = toFirstExampleRecord(payload);
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const firstQuestion = toRecord(questionRecords[0]);

  const source =
    Object.keys(directExample).length > 0
      ? directExample
      : Object.keys(firstQuestion).length > 0
        ? firstQuestion
        : null;

  if (!source) {
    return createDefaultTrueFalseSentenceExample();
  }

  const sentenceZh = toStringValue(source.sentenceZh);
  const zh = toStringValue(source.zh);

  return {
    sentenceZh,
    sentenceEn: toStringValue(source.sentenceEn),
    sentencePinyin:
      toStringValue(source.sentencePinyin) || toTonePinyin(sentenceZh),
    zh,
    en: toStringValue(source.en),
    pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
    order: toNumberValue(source.order, 0),
    answer: toBooleanValue(source.answer, true),
  };
}

export function readTrueFalsePictureQuestions(
  payload: Record<string, unknown>,
): TrueFalsePictureQuestionDraft[] {
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, index) => {
    const source = toRecord(question);
    const zh = toStringValue(source.zh);

    return {
      zh,
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
      order: toNumberValue(source.order, index + 1),
      picture: toStringValue(source.picture),
      answer: toBooleanValue(source.answer, true),
    };
  });

  return mapped.length > 0
    ? mapped
    : [createDefaultTrueFalsePictureQuestion(0)];
}

export function readTrueFalsePictureExample(
  payload: Record<string, unknown>,
): TrueFalsePictureExampleDraft {
  const directExample = toFirstExampleRecord(payload);
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const firstQuestion = toRecord(questionRecords[0]);

  const source =
    Object.keys(directExample).length > 0
      ? directExample
      : Object.keys(firstQuestion).length > 0
        ? firstQuestion
        : null;

  if (!source) {
    return createDefaultTrueFalsePictureExample();
  }

  const zh = toStringValue(source.zh);

  return {
    zh,
    en: toStringValue(source.en),
    pinyin: toStringValue(source.pinyin) || toTonePinyin(zh),
    order: toNumberValue(source.order, 0),
    answer: toBooleanValue(source.answer, true),
    picture: toStringValue(source.picture),
  };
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

  const numeric = Number(normalized);
  if (Number.isFinite(numeric)) {
    const resolved = Math.trunc(numeric);
    return resolved >= 1 ? resolved : null;
  }

  if (/^[A-Z]+$/.test(normalized)) {
    if (normalized.length === 1) {
      return normalized.charCodeAt(0) - 64;
    }

    let result = 0;
    for (const char of normalized) {
      result = result * 26 + (char.charCodeAt(0) - 64);
    }
    return result >= 1 ? result : null;
  }

  return null;
}

function toRearrangeOrderLabel(value: unknown, fallbackOrder: number): string {
  if (typeof value === "string") {
    const normalized = value.trim().toUpperCase();
    if (/^[A-Z]+$/.test(normalized)) {
      return normalized;
    }
  }

  const numericOrder = toPositiveOrderLike(value) ?? fallbackOrder;
  return toOrderLetters(numericOrder);
}

function toRearrangeSortOrder(value: number | string, fallbackOrder: number) {
  return toPositiveOrderLike(value) ?? fallbackOrder;
}

function parseRearrangeAnswerOrderTokens(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry, index) => toRearrangeOrderLabel(entry, index + 1))
      .filter((entry) => entry.length > 0);
  }

  const normalized = toStringValue(value).trim().toUpperCase();
  if (!normalized) {
    return [];
  }

  if (/^[A-Z]+$/.test(normalized)) {
    return Array.from(normalized);
  }

  return normalized
    .split(/[\s,\/\-|>]+/)
    .map((entry, index) => toRearrangeOrderLabel(entry, index + 1))
    .filter((entry) => entry.length > 0);
}

function resolveRearrangeAnswerOrder(args: {
  answerSequenceValue: unknown;
  answerOrderValue: unknown;
  validOrders: string[];
}): string {
  const { answerSequenceValue, answerOrderValue, validOrders } = args;

  const candidateTokens = [
    parseRearrangeAnswerOrderTokens(answerSequenceValue),
    parseRearrangeAnswerOrderTokens(answerOrderValue),
  ].find((tokens) => tokens.length > 0);

  if (!candidateTokens || validOrders.length === 0) {
    return "";
  }

  if (candidateTokens.length !== validOrders.length) {
    return "";
  }

  const seen = new Set<string>();
  const isValid = candidateTokens.every((token) => {
    if (!validOrders.includes(token)) {
      return false;
    }

    if (seen.has(token)) {
      return false;
    }

    seen.add(token);
    return true;
  });

  return isValid ? candidateTokens.join("") : "";
}

function readRearrangePartsFromSource(
  source: Record<string, unknown>,
  type: ExerciseType,
): RearrangeWordDraft[] {
  const prefersSentences = type === "rearrange-sentences";
  const sentenceRecords = Array.isArray(source.sentences)
    ? source.sentences
    : [];
  const wordRecords = Array.isArray(source.words) ? source.words : [];
  const partRecords = prefersSentences
    ? sentenceRecords.length > 0
      ? sentenceRecords
      : wordRecords
    : wordRecords.length > 0
      ? wordRecords
      : sentenceRecords;

  const parts = partRecords.map((part, partIndex) => {
    const partSource = toRecord(part);
    const zh = toStringValue(partSource.zh);
    const order = prefersSentences
      ? toRearrangeOrderLabel(partSource.order, partIndex + 1)
      : toNumberValue(partSource.order, partIndex + 1);

    return {
      zh,
      en: toStringValue(partSource.en),
      pinyin: toStringValue(partSource.pinyin) || toTonePinyin(zh),
      order,
    };
  });

  return parts.length > 0
    ? parts
    : [createDefaultRearrangeWord(0), createDefaultRearrangeWord(1)];
}

function readRearrangeDraftFromSource(args: {
  source: Record<string, unknown>;
  fallbackOrder: number;
  type: ExerciseType;
}): RearrangeQuestionDraft {
  const { source, fallbackOrder, type } = args;
  const words = readRearrangePartsFromSource(source, type);
  const usesSentenceLabels = type === "rearrange-sentences";
  const orderedWords = words
    .slice()
    .sort(
      (a, b) =>
        toRearrangeSortOrder(a.order, 1) - toRearrangeSortOrder(b.order, 1),
    );

  const fallbackSentenceZh = orderedWords
    .map((word) => word.zh.trim())
    .filter(Boolean)
    .join("");

  const normalizedValidOrders = orderedWords.map((word, wordIndex) =>
    toRearrangeOrderLabel(word.order, wordIndex + 1),
  );

  const fallbackAnswerOrder = normalizedValidOrders.join("");

  const configuredAnswerOrder = resolveRearrangeAnswerOrder({
    answerSequenceValue: source.answerSequence,
    answerOrderValue: source.answerOrder,
    validOrders: normalizedValidOrders,
  });

  return {
    order: toNumberValue(source.order, fallbackOrder),
    sentenceZh: toStringValue(source.sentenceZh) || fallbackSentenceZh,
    sentenceEn: toStringValue(source.sentenceEn),
    sentencePinyin:
      toStringValue(source.sentencePinyin) ||
      toTonePinyin(toStringValue(source.sentenceZh) || fallbackSentenceZh),
    answerOrder:
      usesSentenceLabels && configuredAnswerOrder
        ? configuredAnswerOrder
        : usesSentenceLabels && fallbackAnswerOrder
          ? fallbackAnswerOrder
          : "AB",
    words: usesSentenceLabels
      ? words.map((word, wordIndex) => ({
          ...word,
          order: toRearrangeOrderLabel(word.order, wordIndex + 1),
        }))
      : words,
  };
}

export function readRearrangeQuestions(
  payload: Record<string, unknown>,
  type: ExerciseType,
): RearrangeQuestionDraft[] {
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, questionIndex) => {
    const source = toRecord(question);
    return readRearrangeDraftFromSource({
      source,
      fallbackOrder: questionIndex + 1,
      type,
    });
  });

  return mapped.length > 0 ? mapped : [createDefaultRearrangeQuestion(0, type)];
}

export function readRearrangeExamples(
  payload: Record<string, unknown>,
  type: ExerciseType,
): RearrangeExampleDraft[] {
  const directExamples = Array.isArray(payload.examples)
    ? payload.examples
    : [];
  const mappedDirectExamples = directExamples
    .map((entry, index) => {
      const source = toRecord(entry);
      if (Object.keys(source).length === 0) {
        return null;
      }

      return readRearrangeDraftFromSource({
        source,
        fallbackOrder: index,
        type,
      });
    })
    .filter((entry): entry is RearrangeExampleDraft => entry !== null);

  if (mappedDirectExamples.length > 0) {
    return mappedDirectExamples;
  }

  const directExample = toFirstExampleRecord(payload);
  if (Object.keys(directExample).length > 0) {
    return [
      readRearrangeDraftFromSource({
        source: directExample,
        fallbackOrder: 0,
        type,
      }),
    ];
  }

  const questions = readRearrangeQuestions(payload, type);
  const firstQuestion = questions[0];
  if (firstQuestion) {
    return [
      {
        ...firstQuestion,
        order: 0,
      },
    ];
  }

  return [createDefaultRearrangeExample(type)];
}

function normalizePictureAnswer(value: unknown): string {
  const normalized = toStringValue(value).trim().toUpperCase();
  return ANSWER_ORDER_VALUES.has(normalized) ? normalized : "";
}

function createPictureLookup(payload: Record<string, unknown>) {
  const pictures = toRecord(payload.pictures);
  const lookup = new Map<string, string>();

  Object.entries(pictures).forEach(([order, value]) => {
    const normalizedOrder = normalizePictureAnswer(order);
    const picture = toStringValue(value).trim();
    if (!normalizedOrder || !picture) {
      return;
    }

    lookup.set(normalizedOrder, picture);
  });

  return lookup;
}

function readPictureOrderCandidates(
  source: Record<string, unknown>,
  fallbackOrder: string,
) {
  const orders = [
    source.answer,
    source.pictureOrder,
    ...(Array.isArray(source.pictureOrders) ? source.pictureOrders : []),
    fallbackOrder,
  ]
    .map((candidate) => normalizePictureAnswer(candidate))
    .filter((candidate): candidate is string => Boolean(candidate));

  return [...new Set(orders)];
}

function resolvePictureToSentencePicture(args: {
  source: Record<string, unknown>;
  fallbackOrder: string;
  pictureLookup: Map<string, string>;
}): string {
  const { source, fallbackOrder, pictureLookup } = args;

  const directPicture = toStringValue(
    source.picture || source.photo || source.image,
  ).trim();
  if (directPicture) {
    return directPicture;
  }

  const candidateOrders = readPictureOrderCandidates(source, fallbackOrder);
  for (const order of candidateOrders) {
    const picture = pictureLookup.get(order);
    if (picture) {
      return picture;
    }
  }

  return "";
}

function readPictureToSentenceWord(
  source: Record<string, unknown>,
): PictureToSentenceWordDraft {
  const directWord = toRecord(source.word);
  if (Object.keys(directWord).length > 0) {
    const zh = toStringValue(directWord.zh).trim();
    const en = toStringValue(directWord.en).trim();
    const pinyin =
      toStringValue(directWord.pinyin).trim() || toTonePinyin(zh || en);

    return {
      zh,
      en,
      pinyin,
    };
  }

  const legacyWords = Array.isArray(source.words) ? source.words : [];
  const firstWordSource = legacyWords
    .map((word) => toRecord(word))
    .sort(
      (left, right) =>
        toNumberValue(left.order, Number.MAX_SAFE_INTEGER) -
        toNumberValue(right.order, Number.MAX_SAFE_INTEGER),
    )[0];

  if (firstWordSource) {
    const zh = toStringValue(firstWordSource.zh).trim();
    const en = toStringValue(firstWordSource.en).trim();
    const pinyin =
      toStringValue(firstWordSource.pinyin).trim() || toTonePinyin(zh || en);

    return {
      zh,
      en,
      pinyin,
    };
  }

  const fallbackZh = toStringValue(source.zh).trim();
  const fallbackEn = toStringValue(source.en).trim();
  const fallbackPinyin =
    toStringValue(source.pinyin).trim() ||
    toTonePinyin(fallbackZh || fallbackEn);

  return {
    zh: fallbackZh,
    en: fallbackEn,
    pinyin: fallbackPinyin,
  };
}

function readPictureToSentenceDraft(args: {
  source: Record<string, unknown>;
  fallbackOrder: number;
  pictureLookup: Map<string, string>;
}): PictureToSentenceQuestionDraft {
  const { source, fallbackOrder, pictureLookup } = args;
  const order = toNumberValue(source.order, fallbackOrder);
  const normalizedOrder = toOrderLetter(Math.max(order, 1) - 1);
  const word = readPictureToSentenceWord(source);
  const fallbackSentenceZh = word.zh.trim();

  return {
    order,
    picture: resolvePictureToSentencePicture({
      source,
      fallbackOrder: normalizedOrder,
      pictureLookup,
    }),
    word,
    sentenceZh: toStringValue(source.sentenceZh).trim() || fallbackSentenceZh,
    sentenceEn: toStringValue(source.sentenceEn).trim(),
    sentencePinyin:
      toStringValue(source.sentencePinyin).trim() ||
      toTonePinyin(
        toStringValue(source.sentenceZh).trim() || fallbackSentenceZh,
      ),
  };
}

export function readPictureToSentenceQuestions(
  payload: Record<string, unknown>,
): PictureToSentenceQuestionDraft[] {
  const pictureLookup = createPictureLookup(payload);
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, questionIndex) =>
    readPictureToSentenceDraft({
      source: toRecord(question),
      fallbackOrder: questionIndex + 1,
      pictureLookup,
    }),
  );

  return mapped.length > 0
    ? mapped
    : [createDefaultPictureToSentenceQuestion(0)];
}

export function readPictureToSentenceExamples(
  payload: Record<string, unknown>,
): PictureToSentenceExampleDraft[] {
  const pictureLookup = createPictureLookup(payload);
  const directExamples = Array.isArray(payload.examples)
    ? payload.examples
    : [];
  const mappedDirectExamples = directExamples
    .map((entry, index) => {
      const source = toRecord(entry);
      if (Object.keys(source).length === 0) {
        return null;
      }

      return readPictureToSentenceDraft({
        source,
        fallbackOrder: index,
        pictureLookup,
      });
    })
    .filter((entry): entry is PictureToSentenceExampleDraft => entry !== null);

  if (mappedDirectExamples.length > 0) {
    return mappedDirectExamples;
  }

  const directExample = toFirstExampleRecord(payload);
  if (Object.keys(directExample).length > 0) {
    return [
      readPictureToSentenceDraft({
        source: directExample,
        fallbackOrder: 0,
        pictureLookup,
      }),
    ];
  }

  const questions = readPictureToSentenceQuestions(payload);
  const firstQuestion = questions[0];
  if (firstQuestion) {
    return [
      {
        ...firstQuestion,
        order: 0,
      },
    ];
  }

  return [createDefaultPictureToSentenceExample()];
}
