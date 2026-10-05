import type { ExerciseType } from "@repo/types";

const ANSWER_A_TO_F = new Set(["A", "B", "C", "D", "E", "F"]);
const LETTER_ORDER_PATTERN = /^[A-Z]$/;

type ValidationResult = {
  errors: string[];
};

function toRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }

  return value as Record<string, unknown>;
}

function toArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

function isValidUrl(value: unknown): boolean {
  if (!isNonEmptyString(value)) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return Boolean(parsed.protocol && parsed.host);
  } catch {
    return false;
  }
}

function hasObjectKeys(value: Record<string, unknown>) {
  return Object.keys(value).length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    Number.isFinite(value) &&
    value >= 0
  );
}

function isPositiveInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    Number.isFinite(value) &&
    value >= 1
  );
}

function parsePositiveOrderValue(value: unknown): number | null {
  if (isPositiveInteger(value)) {
    return value;
  }

  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return null;
  }

  const parsed = Number(normalized);
  if (Number.isInteger(parsed) && Number.isFinite(parsed) && parsed >= 1) {
    return parsed;
  }

  if (LETTER_ORDER_PATTERN.test(normalized)) {
    return normalized.charCodeAt(0) - 64;
  }

  return null;
}

function parseOrderTokens(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .map((entry) => (typeof entry === "string" ? entry : String(entry ?? "")))
      .map((entry) => entry.trim().toUpperCase())
      .filter((entry) => entry.length > 0);
  }

  if (typeof value !== "string") {
    return [];
  }

  const normalized = value.trim().toUpperCase();
  if (!normalized) {
    return [];
  }

  if (/^[A-Z]+$/.test(normalized)) {
    return Array.from(normalized);
  }

  return normalized
    .split(/[\s,\/\-|>]+/)
    .map((entry) => entry.trim().toUpperCase())
    .filter((entry) => entry.length > 0);
}

function validateRequiredString(
  value: unknown,
  path: string,
  errors: string[],
  label: string,
) {
  if (!isNonEmptyString(value)) {
    errors.push(`${path}: ${label} is required.`);
  }
}

function validateQuestionBase(
  question: Record<string, unknown>,
  path: string,
  errors: string[],
  requirePinyin = false,
) {
  validateRequiredString(question.zh, `${path}.zh`, errors, "ZH text");
  validateRequiredString(question.en, `${path}.en`, errors, "EN text");
  if (requirePinyin) {
    validateRequiredString(question.pinyin, `${path}.pinyin`, errors, "Pinyin");
  }

  if (!isNonNegativeInteger(question.order)) {
    errors.push(`${path}.order: order must be an integer >= 0.`);
  }
}

function validateOptionArray(
  value: unknown,
  path: string,
  errors: string[],
  min: number,
  max: number,
  answerSet?: Set<string>,
  requirePinyin = false,
) {
  const options = toArray(value);
  if (options.length < min || options.length > max) {
    errors.push(`${path}: requires ${min}-${max} options.`);
  }

  const seenOrders = new Set<string>();
  options.forEach((option, index) => {
    const optionPath = `${path}[${index}]`;
    const optionRecord = toRecord(option);
    validateRequiredString(
      optionRecord.zh,
      `${optionPath}.zh`,
      errors,
      "Option ZH",
    );
    validateRequiredString(
      optionRecord.en,
      `${optionPath}.en`,
      errors,
      "Option EN",
    );
    if (requirePinyin) {
      validateRequiredString(
        optionRecord.pinyin,
        `${optionPath}.pinyin`,
        errors,
        "Option pinyin",
      );
    }
    validateRequiredString(
      optionRecord.order,
      `${optionPath}.order`,
      errors,
      "Option order",
    );

    if (isNonEmptyString(optionRecord.order)) {
      const normalized = optionRecord.order.trim().toUpperCase();
      if (answerSet && !answerSet.has(normalized)) {
        errors.push(
          `${optionPath}.order: must be one of ${Array.from(answerSet).join("/")}.`,
        );
      }

      if (seenOrders.has(normalized)) {
        errors.push(`${optionPath}.order: duplicate order '${normalized}'.`);
      }
      seenOrders.add(normalized);
    }
  });

  return seenOrders;
}

function validateQuestionsArray(
  value: unknown,
  path: string,
  errors: string[],
) {
  const questions = toArray(value);
  if (questions.length < 1 || questions.length > 20) {
    errors.push(`${path}: requires 1-20 questions.`);
  }
  return questions;
}

type ExampleEntry = {
  path: string;
  record: Record<string, unknown>;
};

function getExampleEntries(payload: Record<string, unknown>): ExampleEntry[] {
  const examplesValue = payload.examples;
  if (Array.isArray(examplesValue)) {
    const entries = examplesValue
      .map((value, index) => ({
        path: `examples[${index}]`,
        record: toRecord(value),
      }))
      .filter((entry) => hasObjectKeys(entry.record));

    if (entries.length > 0) {
      return entries;
    }
  }

  const exampleRecord = toRecord(payload.example);
  if (hasObjectKeys(exampleRecord)) {
    return [{ path: "example", record: exampleRecord }];
  }

  return [];
}

function validatePictureArray(
  value: unknown,
  path: string,
  errors: string[],
  options?: {
    min?: number;
    max?: number;
  },
) {
  const min = options?.min ?? 2;
  const max = options?.max ?? 6;
  const pictures = toArray(value);
  if (pictures.length < min || pictures.length > max) {
    errors.push(`${path}: requires ${min}-${max} pictures.`);
  }

  const seenOrders = new Set<string>();
  pictures.forEach((picture, index) => {
    const picturePath = `${path}[${index}]`;
    const pictureRecord = toRecord(picture);

    const urlValue = isNonEmptyString(pictureRecord.url)
      ? pictureRecord.url.trim()
      : "";
    if (urlValue && !isValidUrl(urlValue)) {
      errors.push(`${picturePath}.url: must be a valid URL when provided.`);
    }

    if (!isNonEmptyString(pictureRecord.order)) {
      errors.push(`${picturePath}.order: is required.`);
      return;
    }

    const normalized = pictureRecord.order.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalized)) {
      errors.push(`${picturePath}.order: must be one of A/B/C/D/E/F.`);
    }

    if (seenOrders.has(normalized)) {
      errors.push(`${picturePath}.order: duplicate order '${normalized}'.`);
    }

    seenOrders.add(normalized);
  });

  return seenOrders;
}

function validateChooseOptionsPayload(
  payload: Record<string, unknown>,
  errors: string[],
  options: {
    requirePassageFields: boolean;
    allowPassageFields?: boolean;
    minOptions: number;
    maxOptions: number;
    answerSet: Set<string>;
  },
) {
  const {
    requirePassageFields,
    allowPassageFields = false,
    minOptions,
    maxOptions,
    answerSet,
  } = options;

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );

  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, false);

    const hasAnyPassageField =
      isNonEmptyString(questionRecord.passageZh) ||
      isNonEmptyString(questionRecord.passageEn) ||
      isNonEmptyString(questionRecord.passagePinyin);
    const validatePassageFields =
      requirePassageFields || (allowPassageFields && hasAnyPassageField);

    if (validatePassageFields) {
      validateRequiredString(
        questionRecord.passageZh,
        `${questionPath}.passageZh`,
        errors,
        "Passage ZH",
      );
      validateRequiredString(
        questionRecord.passageEn,
        `${questionPath}.passageEn`,
        errors,
        "Passage EN",
      );
    }

    const optionOrders = validateOptionArray(
      questionRecord.options,
      `${questionPath}.options`,
      errors,
      minOptions,
      maxOptions,
      answerSet,
    );

    if (!isNonEmptyString(questionRecord.answer)) {
      errors.push(`${questionPath}.answer: is required.`);
      return;
    }

    const normalizedAnswer = questionRecord.answer.trim().toUpperCase();
    if (!answerSet.has(normalizedAnswer)) {
      errors.push(
        `${questionPath}.answer: must be one of ${Array.from(answerSet).join("/")}.`,
      );
    }

    if (optionOrders.size > 0 && !optionOrders.has(normalizedAnswer)) {
      errors.push(
        `${questionPath}.answer: must match one of the option orders.`,
      );
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    const hasAnyExamplePassageField =
      isNonEmptyString(exampleRecord.passageZh) ||
      isNonEmptyString(exampleRecord.passageEn) ||
      isNonEmptyString(exampleRecord.passagePinyin);
    const validateExamplePassageFields =
      requirePassageFields || (allowPassageFields && hasAnyExamplePassageField);

    validateQuestionBase(exampleRecord, examplePath, errors, false);

    if (validateExamplePassageFields) {
      validateRequiredString(
        exampleRecord.passageZh,
        `${examplePath}.passageZh`,
        errors,
        "Passage ZH",
      );
      validateRequiredString(
        exampleRecord.passageEn,
        `${examplePath}.passageEn`,
        errors,
        "Passage EN",
      );
    }

    const exampleOptionOrders = validateOptionArray(
      exampleRecord.options,
      `${examplePath}.options`,
      errors,
      minOptions,
      maxOptions,
      answerSet,
    );

    if (!isNonEmptyString(exampleRecord.answer)) {
      errors.push(`${examplePath}.answer: is required.`);
      continue;
    }

    const normalizedExampleAnswer = exampleRecord.answer.trim().toUpperCase();
    if (!answerSet.has(normalizedExampleAnswer)) {
      errors.push(
        `${examplePath}.answer: must be one of ${Array.from(answerSet).join("/")}.`,
      );
    }

    if (
      exampleOptionOrders.size > 0 &&
      !exampleOptionOrders.has(normalizedExampleAnswer)
    ) {
      errors.push(
        `${examplePath}.answer: must match one of the option orders.`,
      );
    }
  }
}

function validatePictureChoicePayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const pictureOrders = validatePictureArray(
    payload.pictures,
    "pictures",
    errors,
  );
  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );

  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, false);

    if (!isNonEmptyString(questionRecord.answer)) {
      errors.push(`${questionPath}.answer: is required.`);
      return;
    }

    const normalizedAnswer = questionRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalizedAnswer)) {
      errors.push(`${questionPath}.answer: must be one of A/B/C/D/E/F.`);
      return;
    }

    if (pictureOrders.size > 0 && !pictureOrders.has(normalizedAnswer)) {
      errors.push(
        `${questionPath}.answer: must match one of the picture orders.`,
      );
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    validateQuestionBase(exampleRecord, examplePath, errors, false);

    if (!isNonEmptyString(exampleRecord.answer)) {
      errors.push(`${examplePath}.answer: is required.`);
      continue;
    }

    const normalizedExampleAnswer = exampleRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalizedExampleAnswer)) {
      errors.push(`${examplePath}.answer: must be one of A/B/C/D/E/F.`);
      continue;
    }

    if (pictureOrders.size > 0 && !pictureOrders.has(normalizedExampleAnswer)) {
      errors.push(
        `${examplePath}.answer: must match one of the picture orders.`,
      );
    }
  }
}

function validateTrueFalseSentencePayload(
  payload: Record<string, unknown>,
  errors: string[],
  requireSentenceContext: boolean,
) {
  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );

  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, false);

    const hasAnySentenceContextField =
      isNonEmptyString(questionRecord.sentenceZh) ||
      isNonEmptyString(questionRecord.sentenceEn) ||
      isNonEmptyString(questionRecord.sentencePinyin);

    if (requireSentenceContext || hasAnySentenceContextField) {
      validateRequiredString(
        questionRecord.sentenceZh,
        `${questionPath}.sentenceZh`,
        errors,
        "Sentence ZH",
      );
      validateRequiredString(
        questionRecord.sentenceEn,
        `${questionPath}.sentenceEn`,
        errors,
        "Sentence EN",
      );
    }

    if (typeof questionRecord.answer !== "boolean") {
      errors.push(`${questionPath}.answer: must be true or false.`);
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    validateQuestionBase(exampleRecord, examplePath, errors, false);

    const hasAnySentenceContextField =
      isNonEmptyString(exampleRecord.sentenceZh) ||
      isNonEmptyString(exampleRecord.sentenceEn) ||
      isNonEmptyString(exampleRecord.sentencePinyin);

    if (requireSentenceContext || hasAnySentenceContextField) {
      validateRequiredString(
        exampleRecord.sentenceZh,
        `${examplePath}.sentenceZh`,
        errors,
        "Sentence ZH",
      );
      validateRequiredString(
        exampleRecord.sentenceEn,
        `${examplePath}.sentenceEn`,
        errors,
        "Sentence EN",
      );
    }

    if (typeof exampleRecord.answer !== "boolean") {
      errors.push(`${examplePath}.answer: must be true or false.`);
    }
  }
}

function validateTrueFalsePicturePayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );

  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, false);

    const pictureValue = isNonEmptyString(questionRecord.picture)
      ? questionRecord.picture.trim()
      : "";
    if (pictureValue && !isValidUrl(pictureValue)) {
      errors.push(
        `${questionPath}.picture: must be a valid URL when provided.`,
      );
    }

    if (typeof questionRecord.answer !== "boolean") {
      errors.push(`${questionPath}.answer: must be true or false.`);
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    validateQuestionBase(exampleRecord, examplePath, errors, false);

    const examplePictureValue = isNonEmptyString(exampleRecord.picture)
      ? exampleRecord.picture.trim()
      : "";
    if (examplePictureValue && !isValidUrl(examplePictureValue)) {
      errors.push(`${examplePath}.picture: must be a valid URL when provided.`);
    }

    if (typeof exampleRecord.answer !== "boolean") {
      errors.push(`${examplePath}.answer: must be true or false.`);
    }
  }
}

function validateRearrangeWordsPayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );

  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);

    if (!isNonNegativeInteger(questionRecord.order)) {
      errors.push(`${questionPath}.order: order must be an integer >= 0.`);
    }

    validateRequiredString(
      questionRecord.sentenceZh,
      `${questionPath}.sentenceZh`,
      errors,
      "Correct Sentence (ZH)",
    );

    const words = toArray(questionRecord.words);
    if (words.length < 2 || words.length > 20) {
      errors.push(`${questionPath}.words: requires 2-20 words.`);
    }

    const seenWordOrders = new Set<number>();
    words.forEach((word, wordIndex) => {
      const wordPath = `${questionPath}.words[${wordIndex}]`;
      const wordRecord = toRecord(word);
      validateRequiredString(
        wordRecord.zh,
        `${wordPath}.zh`,
        errors,
        "Word ZH",
      );

      if (!isPositiveInteger(wordRecord.order)) {
        errors.push(`${wordPath}.order: order must be an integer >= 1.`);
        return;
      }

      const normalizedOrder = wordRecord.order;
      if (seenWordOrders.has(normalizedOrder)) {
        errors.push(
          `${wordPath}.order: duplicate word order '${normalizedOrder}'.`,
        );
      }
      seenWordOrders.add(normalizedOrder);
    });
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    if (!isNonNegativeInteger(exampleRecord.order)) {
      errors.push(`${examplePath}.order: order must be an integer >= 0.`);
    }

    validateRequiredString(
      exampleRecord.sentenceZh,
      `${examplePath}.sentenceZh`,
      errors,
      "Correct Sentence (ZH)",
    );

    const words = toArray(exampleRecord.words);
    if (words.length < 2 || words.length > 20) {
      errors.push(`${examplePath}.words: requires 2-20 words.`);
      continue;
    }

    const seenWordOrders = new Set<number>();
    words.forEach((word, wordIndex) => {
      const wordPath = `${examplePath}.words[${wordIndex}]`;
      const wordRecord = toRecord(word);
      validateRequiredString(
        wordRecord.zh,
        `${wordPath}.zh`,
        errors,
        "Word ZH",
      );

      if (!isPositiveInteger(wordRecord.order)) {
        errors.push(`${wordPath}.order: order must be an integer >= 1.`);
        return;
      }

      const normalizedOrder = wordRecord.order;
      if (seenWordOrders.has(normalizedOrder)) {
        errors.push(
          `${wordPath}.order: duplicate word order '${normalizedOrder}'.`,
        );
      }
      seenWordOrders.add(normalizedOrder);
    });
  }
}

function validateRearrangeSentencesPayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const validateEntry = (
    entryRecord: Record<string, unknown>,
    entryPath: string,
    label: string,
  ) => {
    if (!isNonNegativeInteger(entryRecord.order)) {
      errors.push(`${entryPath}.order: order must be an integer >= 0.`);
    }

    const sentences = toArray(entryRecord.sentences);
    if (sentences.length < 2 || sentences.length > 20) {
      errors.push(`${entryPath}.sentences: requires 2-20 sentence parts.`);
    }

    const sentenceOrders = new Set<number>();
    sentences.forEach((sentence, sentenceIndex) => {
      const sentencePath = `${entryPath}.sentences[${sentenceIndex}]`;
      const sentenceRecord = toRecord(sentence);

      validateRequiredString(
        sentenceRecord.zh,
        `${sentencePath}.zh`,
        errors,
        `${label} part ZH`,
      );

      const normalizedOrder = parsePositiveOrderValue(sentenceRecord.order);
      if (normalizedOrder === null) {
        errors.push(
          `${sentencePath}.order: order must be an integer >= 1 or letter A-Z.`,
        );
        return;
      }

      if (sentenceOrders.has(normalizedOrder)) {
        errors.push(
          `${sentencePath}.order: duplicate sentence part order '${normalizedOrder}'.`,
        );
      }

      sentenceOrders.add(normalizedOrder);
    });

    const answerOrderCandidate = [
      {
        field: "answerSequence",
        tokens: parseOrderTokens(entryRecord.answerSequence),
      },
      {
        field: "answerOrder",
        tokens: parseOrderTokens(entryRecord.answerOrder),
      },
    ].find((candidate) => candidate.tokens.length > 0);

    const answerOrder = answerOrderCandidate?.tokens ?? [];
    const answerOrderField = answerOrderCandidate?.field ?? "answerOrder";

    if (answerOrder.length < 2) {
      errors.push(
        `${entryPath}.answerOrder: requires 2+ order values (or provide answerSequence like BAC).`,
      );
      return;
    }

    if (sentences.length >= 2 && answerOrder.length !== sentences.length) {
      errors.push(
        `${entryPath}.${answerOrderField}: must have the same number of items as sentences.`,
      );
    }

    const seenAnswerOrders = new Set<number>();

    answerOrder.forEach((answerOrderItem, answerOrderIndex) => {
      const answerOrderPath = `${entryPath}.${answerOrderField}[${answerOrderIndex}]`;
      const normalizedAnswerOrder = parsePositiveOrderValue(answerOrderItem);
      if (normalizedAnswerOrder === null) {
        errors.push(
          `${answerOrderPath}: must be an integer or letter sentence part order >= 1 (A=1, B=2, ...).`,
        );
        return;
      }

      if (seenAnswerOrders.has(normalizedAnswerOrder)) {
        errors.push(
          `${answerOrderPath}: duplicate answer order value '${normalizedAnswerOrder}'.`,
        );
      }

      seenAnswerOrders.add(normalizedAnswerOrder);

      if (
        sentenceOrders.size > 0 &&
        !sentenceOrders.has(normalizedAnswerOrder)
      ) {
        errors.push(
          `${answerOrderPath}: must reference an existing sentence part order.`,
        );
      }
    });
  };

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  questions.forEach((question, index) => {
    validateEntry(toRecord(question), `questions[${index}]`, "Question");
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    validateEntry(entry.record, entry.path, "Example");
  }
}

function validatePictureToSentencePayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const validateEntry = (
    entryRecord: Record<string, unknown>,
    entryPath: string,
  ) => {
    if (!isNonNegativeInteger(entryRecord.order)) {
      errors.push(`${entryPath}.order: order must be an integer >= 0.`);
    }

    if (!isNonEmptyString(entryRecord.picture)) {
      errors.push(`${entryPath}.picture: is required.`);
    }

    const wordRecord = toRecord(entryRecord.word);
    validateRequiredString(
      wordRecord.zh,
      `${entryPath}.word.zh`,
      errors,
      "Word ZH",
    );

    validateRequiredString(
      entryRecord.sentenceZh,
      `${entryPath}.sentenceZh`,
      errors,
      "Answer sentence ZH",
    );
  };

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  questions.forEach((question, index) => {
    validateEntry(toRecord(question), `questions[${index}]`);
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    validateEntry(entry.record, entry.path);
  }
}

function hasGroupedChooseRightQuestions(value: unknown): boolean {
  return toArray(value).some((entry) =>
    Array.isArray(toRecord(entry).questions),
  );
}

function validateChooseRightSubQuestion(
  subQuestionRecord: Record<string, unknown>,
  subQuestionPath: string,
  errors: string[],
) {
  validateQuestionBase(subQuestionRecord, subQuestionPath, errors, false);

  const optionOrders = validateOptionArray(
    subQuestionRecord.options,
    `${subQuestionPath}.options`,
    errors,
    2,
    6,
    ANSWER_A_TO_F,
  );

  if (!isNonEmptyString(subQuestionRecord.answer)) {
    errors.push(`${subQuestionPath}.answer: is required.`);
    return;
  }

  const normalizedAnswer = subQuestionRecord.answer.trim().toUpperCase();
  if (!ANSWER_A_TO_F.has(normalizedAnswer)) {
    errors.push(`${subQuestionPath}.answer: must be one of A/B/C/D/E/F.`);
  }

  if (optionOrders.size > 0 && !optionOrders.has(normalizedAnswer)) {
    errors.push(
      `${subQuestionPath}.answer: must match one of the option orders.`,
    );
  }
}

function validateChooseRightPassage(
  passageRecord: Record<string, unknown>,
  passagePath: string,
  errors: string[],
) {
  if (!isNonNegativeInteger(passageRecord.order)) {
    errors.push(`${passagePath}.order: order must be an integer >= 0.`);
  }

  validateRequiredString(
    passageRecord.passageZh,
    `${passagePath}.passageZh`,
    errors,
    "Passage ZH",
  );
  validateRequiredString(
    passageRecord.passageEn,
    `${passagePath}.passageEn`,
    errors,
    "Passage EN",
  );

  const subQuestions = validateQuestionsArray(
    passageRecord.questions,
    `${passagePath}.questions`,
    errors,
  );

  subQuestions.forEach((subQuestion, subQuestionIndex) => {
    const subQuestionPath = `${passagePath}.questions[${subQuestionIndex}]`;
    validateChooseRightSubQuestion(
      toRecord(subQuestion),
      subQuestionPath,
      errors,
    );
  });
}

function validateChooseRightAnswersPayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const groupedQuestions = hasGroupedChooseRightQuestions(payload.questions);
  const groupedExamples = getExampleEntries(payload).some((entry) =>
    Array.isArray(entry.record.questions),
  );

  if (!groupedQuestions && !groupedExamples) {
    validateChooseOptionsPayload(payload, errors, {
      requirePassageFields: true,
      allowPassageFields: true,
      minOptions: 2,
      maxOptions: 6,
      answerSet: ANSWER_A_TO_F,
    });
    return;
  }

  const passages = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  passages.forEach((passage, passageIndex) => {
    const passagePath = `questions[${passageIndex}]`;
    validateChooseRightPassage(toRecord(passage), passagePath, errors);
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    if (Array.isArray(exampleRecord.questions)) {
      validateChooseRightPassage(exampleRecord, examplePath, errors);
      continue;
    }

    validateRequiredString(
      exampleRecord.passageZh,
      `${examplePath}.passageZh`,
      errors,
      "Passage ZH",
    );
    validateRequiredString(
      exampleRecord.passageEn,
      `${examplePath}.passageEn`,
      errors,
      "Passage EN",
    );
    validateChooseRightSubQuestion(exampleRecord, examplePath, errors);
  }
}

function validateFillTheBlanksPayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const optionOrders = validateOptionArray(
    payload.options,
    "options",
    errors,
    1,
    6,
    ANSWER_A_TO_F,
    false,
  );

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, false);

    if (!isNonEmptyString(questionRecord.answer)) {
      errors.push(`${questionPath}.answer: is required.`);
      return;
    }

    const normalized = questionRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalized)) {
      errors.push(`${questionPath}.answer: must be one of A/B/C/D/E/F.`);
      return;
    }

    if (optionOrders.size > 0 && !optionOrders.has(normalized)) {
      errors.push(
        `${questionPath}.answer: must match one of the option orders.`,
      );
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    validateQuestionBase(exampleRecord, examplePath, errors, false);

    if (!isNonEmptyString(exampleRecord.answer)) {
      errors.push(`${examplePath}.answer: is required.`);
      continue;
    }

    const normalized = exampleRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalized)) {
      errors.push(`${examplePath}.answer: must be one of A/B/C/D/E/F.`);
      continue;
    }

    if (optionOrders.size > 0 && !optionOrders.has(normalized)) {
      errors.push(
        `${examplePath}.answer: must match one of the option orders.`,
      );
    }
  }
}

function validateMatchSentencesPayload(
  payload: Record<string, unknown>,
  errors: string[],
) {
  const optionOrders = validateOptionArray(
    payload.options,
    "options",
    errors,
    2,
    6,
    ANSWER_A_TO_F,
    false,
  );

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, false);

    if (!isNonEmptyString(questionRecord.answer)) {
      errors.push(`${questionPath}.answer: is required.`);
      return;
    }

    const normalized = questionRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalized)) {
      errors.push(`${questionPath}.answer: must be one of A/B/C/D/E/F.`);
      return;
    }

    if (optionOrders.size > 0 && !optionOrders.has(normalized)) {
      errors.push(
        `${questionPath}.answer: must match one of the option orders.`,
      );
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    validateQuestionBase(exampleRecord, examplePath, errors, false);

    if (!isNonEmptyString(exampleRecord.answer)) {
      errors.push(`${examplePath}.answer: is required.`);
      continue;
    }

    const normalized = exampleRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_F.has(normalized)) {
      errors.push(`${examplePath}.answer: must be one of A/B/C/D/E/F.`);
      continue;
    }

    if (optionOrders.size > 0 && !optionOrders.has(normalized)) {
      errors.push(
        `${examplePath}.answer: must match one of the option orders.`,
      );
    }
  }
}

export function validateExercisePayload(
  type: ExerciseType,
  payload: Record<string, unknown>,
): ValidationResult {
  const errors: string[] = [];

  switch (type) {
    case "listen-choose-options":
    case "read-choose-options":
      validateChooseOptionsPayload(payload, errors, {
        requirePassageFields: false,
        allowPassageFields: true,
        minOptions: 2,
        maxOptions: 6,
        answerSet: ANSWER_A_TO_F,
      });
      break;
    case "choose-right-answers":
      validateChooseRightAnswersPayload(payload, errors);
      break;
    case "listen-choose-picture":
    case "read-choose-picture":
      validatePictureChoicePayload(payload, errors);
      break;
    case "listen-decide-true-false-picture":
      validateTrueFalsePicturePayload(payload, errors);
      break;
    case "listen-decide-true-false-sentence":
      validateTrueFalseSentencePayload(payload, errors, true);
      break;
    case "read-decide-true-false-sentence":
      validateTrueFalseSentencePayload(payload, errors, true);
      break;
    case "rearrange-words":
      validateRearrangeWordsPayload(payload, errors);
      break;
    case "rearrange-sentences":
      validateRearrangeSentencesPayload(payload, errors);
      break;
    case "picture-to-sentence":
      validatePictureToSentencePayload(payload, errors);
      break;
    case "fill-the-blanks":
      validateFillTheBlanksPayload(payload, errors);
      break;
    case "match-sentences":
      validateMatchSentencesPayload(payload, errors);
      break;
    default:
      errors.push("Unsupported exercise type payload.");
      break;
  }

  return { errors };
}

export function formatPayloadValidationErrors(
  errors: string[],
  maxItems = 6,
): string {
  if (errors.length === 0) {
    return "Payload validation failed.";
  }

  const visible = errors.slice(0, maxItems);
  const suffix =
    errors.length > maxItems
      ? ` (+${errors.length - maxItems} more issues)`
      : "";

  return `${visible.join(" ")}${suffix}`;
}
