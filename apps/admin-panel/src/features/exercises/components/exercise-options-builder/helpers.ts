import type {
  BankOptionsExampleDraft,
  CanonicalOptionDraft,
  PictureChoiceExampleDraft,
  PictureChoiceQuestionDraft,
  PictureDraft,
  QuestionWithAnswerDraft,
  QuestionWithOptionsDraft,
  RearrangeQuestionDraft,
  RearrangeWordDraft,
  TrueFalsePictureQuestionDraft,
  TrueFalseSentenceQuestionDraft,
} from "./types";

const ORDER_LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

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
  const mapped = optionRecords.map((option, index) => {
    const source = toRecord(option);

    return {
      zh: toStringValue(source.zh),
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin),
      order: toStringValue(source.order) || toOrderLetter(index),
    };
  });

  return mapped.length > 0
    ? mapped
    : [createDefaultCanonicalOption(0), createDefaultCanonicalOption(1)];
}

export function readQuestionsWithOptions(
  payload: Record<string, unknown>,
  includePassageFields: boolean,
): QuestionWithOptionsDraft[] {
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const mapped = questionRecords.map((question, index) => {
    const source = toRecord(question);
    const options = normalizeOptions(source.options);

    return {
      zh: toStringValue(source.zh),
      en: toStringValue(source.en),
      pinyin: includePassageFields ? "" : toStringValue(source.pinyin),
      order: toNumberValue(source.order, index + 1),
      answer: toStringValue(source.answer) || options[0]?.order || "A",
      passageZh: includePassageFields ? toStringValue(source.passageZh) : "",
      passageEn: includePassageFields ? toStringValue(source.passageEn) : "",
      passagePinyin: includePassageFields
        ? toStringValue(source.passagePinyin)
        : "",
      questionPinyin: includePassageFields
        ? toStringValue(source.questionPinyin || source.pinyin)
        : "",
      options,
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultQuestionWithOptions(0)];
}

export function readOptionBank(
  payload: Record<string, unknown>,
): CanonicalOptionDraft[] {
  return normalizeOptions(payload.options);
}

export function readQuestionsWithAnswers(
  payload: Record<string, unknown>,
): QuestionWithAnswerDraft[] {
  const questionRecords = Array.isArray(payload.questions)
    ? payload.questions
    : [];
  const mapped = questionRecords.map((question, index) => {
    const source = toRecord(question);

    return {
      zh: toStringValue(source.zh),
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin),
      order: toNumberValue(source.order, index + 1),
      answer: toStringValue(source.answer).trim().toUpperCase(),
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultQuestionWithAnswer(0)];
}

export function readBankOptionsExample(
  payload: Record<string, unknown>,
): BankOptionsExampleDraft {
  const source = toRecord(payload.example);

  if (Object.keys(source).length === 0) {
    return createDefaultBankOptionsExample();
  }

  return {
    zh: toStringValue(source.zh),
    en: toStringValue(source.en),
    pinyin: toStringValue(source.pinyin),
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
    return {
      zh: toStringValue(source.zh),
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin),
      order: toNumberValue(source.order, index + 1),
      answer: (toStringValue(source.answer) || "A").toUpperCase(),
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultPictureChoiceQuestion(0)];
}

export function readPictureChoiceExample(
  payload: Record<string, unknown>,
): PictureChoiceExampleDraft {
  const source = toRecord(payload.example);

  if (Object.keys(source).length === 0) {
    return createDefaultPictureChoiceExample();
  }

  return {
    zh: toStringValue(source.zh),
    en: toStringValue(source.en),
    pinyin: toStringValue(source.pinyin),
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
    return {
      sentenceZh: toStringValue(source.sentenceZh),
      sentenceEn: toStringValue(source.sentenceEn),
      sentencePinyin: toStringValue(source.sentencePinyin),
      zh: toStringValue(source.zh),
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin),
      order: toNumberValue(source.order, index + 1),
      answer: toBooleanValue(source.answer, true),
    };
  });

  return mapped.length > 0
    ? mapped
    : [createDefaultTrueFalseSentenceQuestion(0)];
}

export function readTrueFalsePictureQuestions(
  payload: Record<string, unknown>,
): TrueFalsePictureQuestionDraft[] {
  const records = Array.isArray(payload.questions) ? payload.questions : [];
  const mapped = records.map((question, index) => {
    const source = toRecord(question);
    return {
      zh: toStringValue(source.zh),
      en: toStringValue(source.en),
      pinyin: toStringValue(source.pinyin),
      order: toNumberValue(source.order, index + 1),
      picture: toStringValue(source.picture),
      answer: toBooleanValue(source.answer, true),
    };
  });

  return mapped.length > 0
    ? mapped
    : [createDefaultTrueFalsePictureQuestion(0)];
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
      return {
        zh: toStringValue(wordSource.zh),
        en: toStringValue(wordSource.en),
        pinyin: toStringValue(wordSource.pinyin),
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
      sentencePinyin: toStringValue(source.sentencePinyin),
      words:
        words.length > 0
          ? words
          : [createDefaultRearrangeWord(0), createDefaultRearrangeWord(1)],
    };
  });

  return mapped.length > 0 ? mapped : [createDefaultRearrangeQuestion(0)];
}
