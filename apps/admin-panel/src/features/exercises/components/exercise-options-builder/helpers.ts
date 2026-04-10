import { pinyin } from "pinyin-pro";
import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  PictureChoiceExampleDraft,
  PictureChoiceQuestionDraft,
  PictureDraft,
  QuestionWithAnswerDraft,
  QuestionWithOptionsExampleDraft,
  QuestionWithOptionsDraft,
  RearrangeQuestionDraft,
  RearrangeWordDraft,
  TrueFalsePictureExampleDraft,
  TrueFalsePictureQuestionDraft,
  TrueFalseSentenceExampleDraft,
  TrueFalseSentenceQuestionDraft,
} from "./types";

const ORDER_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

const ANSWER_ORDER_PATTERN = /\b([A-F])\b/i;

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
  existingPinyin: string,
): string {
  return existingPinyin.trim() ? existingPinyin : toTonePinyin(zh);
}

export function toOrderLetter(index: number) {
  return ORDER_LETTERS[index] ?? `X${index + 1}`;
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
): RearrangeQuestionDraft {
  return {
    order: index + 1,
    sentenceZh: "",
    sentenceEn: "",
    sentencePinyin: "",
    words: [createDefaultRearrangeWord(0), createDefaultRearrangeWord(1)],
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

export function readRearrangeQuestions(
  payload: Record<string, unknown>,
): RearrangeQuestionDraft[] {
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, questionIndex) => {
    const source = toRecord(question);
    const wordRecords = Array.isArray(source.words) ? source.words : [];
    const words = wordRecords.map((word, wordIndex) => {
      const wordSource = toRecord(word);
      const zh = toStringValue(wordSource.zh);

      return {
        zh,
        en: toStringValue(wordSource.en),
        pinyin: toStringValue(wordSource.pinyin) || toTonePinyin(zh),
        order: toNumberValue(wordSource.order, wordIndex + 1),
      };
    });
    const fallbackSentenceZh = words
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((word) => word.zh.trim())
      .filter(Boolean)
      .join("");

    return {
      order: toNumberValue(source.order, questionIndex + 1),
      sentenceZh: toStringValue(source.sentenceZh) || fallbackSentenceZh,
      sentenceEn: toStringValue(source.sentenceEn),
      sentencePinyin:
        toStringValue(source.sentencePinyin) ||
        toTonePinyin(toStringValue(source.sentenceZh) || fallbackSentenceZh),
      words:
        words.length > 0
          ? words
          : [createDefaultRearrangeWord(0), createDefaultRearrangeWord(1)],
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultRearrangeQuestion(0)];
}
