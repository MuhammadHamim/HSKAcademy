import type { ExerciseType } from "@repo/types";

const ANSWER_A_TO_C = new Set(["A", "B", "C"]);
const ANSWER_A_TO_F = new Set(["A", "B", "C", "D", "E", "F"]);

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
  requirePinyin = true,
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
    validateRequiredString(
      optionRecord.pinyin,
      `${optionPath}.pinyin`,
      errors,
      "Option pinyin",
    );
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

function validatePictureArray(value: unknown, path: string, errors: string[]) {
  const pictures = toArray(value);
  if (pictures.length < 2 || pictures.length > 6) {
    errors.push(`${path}: requires 2-6 pictures.`);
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
    requireQuestionPinyin: boolean;
    allowPassageFields?: boolean;
  },
) {
  const {
    requirePassageFields,
    requireQuestionPinyin,
    allowPassageFields = false,
  } = options;

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );

  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(
      questionRecord,
      questionPath,
      errors,
      !requireQuestionPinyin,
    );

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
      validateRequiredString(
        questionRecord.passagePinyin,
        `${questionPath}.passagePinyin`,
        errors,
        "Passage pinyin",
      );
    }

    if (requireQuestionPinyin) {
      validateRequiredString(
        questionRecord.questionPinyin,
        `${questionPath}.questionPinyin`,
        errors,
        "Question pinyin",
      );
    }

    const optionOrders = validateOptionArray(
      questionRecord.options,
      `${questionPath}.options`,
      errors,
      2,
      3,
      ANSWER_A_TO_C,
    );

    if (!isNonEmptyString(questionRecord.answer)) {
      errors.push(`${questionPath}.answer: is required.`);
      return;
    }

    const normalizedAnswer = questionRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_C.has(normalizedAnswer)) {
      errors.push(`${questionPath}.answer: must be one of A/B/C.`);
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

    validateQuestionBase(
      exampleRecord,
      examplePath,
      errors,
      !requireQuestionPinyin,
    );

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
      validateRequiredString(
        exampleRecord.passagePinyin,
        `${examplePath}.passagePinyin`,
        errors,
        "Passage pinyin",
      );
    }

    if (requireQuestionPinyin) {
      validateRequiredString(
        exampleRecord.questionPinyin,
        `${examplePath}.questionPinyin`,
        errors,
        "Question pinyin",
      );
    }

    const exampleOptionOrders = validateOptionArray(
      exampleRecord.options,
      `${examplePath}.options`,
      errors,
      2,
      3,
      ANSWER_A_TO_C,
    );

    if (!isNonEmptyString(exampleRecord.answer)) {
      errors.push(`${examplePath}.answer: is required.`);
      continue;
    }

    const normalizedExampleAnswer = exampleRecord.answer.trim().toUpperCase();
    if (!ANSWER_A_TO_C.has(normalizedExampleAnswer)) {
      errors.push(`${examplePath}.answer: must be one of A/B/C.`);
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
    validateQuestionBase(questionRecord, questionPath, errors, true);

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

    validateQuestionBase(exampleRecord, examplePath, errors, true);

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
    validateQuestionBase(questionRecord, questionPath, errors, true);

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
      validateRequiredString(
        questionRecord.sentencePinyin,
        `${questionPath}.sentencePinyin`,
        errors,
        "Sentence pinyin",
      );
    }

    if (typeof questionRecord.answer !== "boolean") {
      errors.push(`${questionPath}.answer: must be true or false.`);
    }
  });

  const exampleEntries = getExampleEntries(payload);
  for (const entry of exampleEntries) {
    const { path: examplePath, record: exampleRecord } = entry;

    validateQuestionBase(exampleRecord, examplePath, errors, true);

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
      validateRequiredString(
        exampleRecord.sentencePinyin,
        `${examplePath}.sentencePinyin`,
        errors,
        "Sentence pinyin",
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
    validateQuestionBase(questionRecord, questionPath, errors, true);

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

    validateQuestionBase(exampleRecord, examplePath, errors, true);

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
      validateRequiredString(
        wordRecord.pinyin,
        `${wordPath}.pinyin`,
        errors,
        "Word pinyin",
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
      validateRequiredString(
        wordRecord.pinyin,
        `${wordPath}.pinyin`,
        errors,
        "Word pinyin",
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
  );

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, true);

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

    validateQuestionBase(exampleRecord, examplePath, errors, true);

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
  );

  const questions = validateQuestionsArray(
    payload.questions,
    "questions",
    errors,
  );
  questions.forEach((question, index) => {
    const questionPath = `questions[${index}]`;
    const questionRecord = toRecord(question);
    validateQuestionBase(questionRecord, questionPath, errors, true);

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

    validateQuestionBase(exampleRecord, examplePath, errors, true);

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
        requireQuestionPinyin: false,
        allowPassageFields: true,
      });
      break;
    case "choose-right-answers":
      validateChooseOptionsPayload(payload, errors, {
        requirePassageFields: true,
        requireQuestionPinyin: true,
        allowPassageFields: true,
      });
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
